import {
  BASKET_DISC_SCALE, BASKET_SCALE, FT, MPH, basketOf, clamp, distance, headingTo, inWater, holeBounds,
  type Hole, type Point,
} from "./holes";
import { treeShape, type Frame, type Simulation, type ThrowSettings, type Wind } from "./physics";
import { noseTilt, windArc, windLift } from "./chainCatch";
import { getStraddle } from "./straddle";
import { getLowBranches, underBranchHeight } from "./lowBranches";
import { hasTerrain, hitsCeiling, terrainHeight } from "./terrain";
import { hitsTree, nearbyTrees } from "./treeCollision";
import { hitsBrush } from "./courseDressing";
import { basketClearance, basketLift } from "./raisedBasket";
import { hitSponsorSign, sponsorSigns } from "./sponsorSigns";

export type BasketPart = "band" | "basket" | "chains" | "pole";
export type BasketHit = { part: BasketPart; frame: number; x: number; y: number; z: number };

const RAD = Math.PI / 180;

function flatClosePuttMiss(
  hole: Hole, lie: Point, settings: ThrowSettings, sim: Simulation, preview: Simulation,
  side: number, rand: () => number, wind?: Wind, rating = 900,
): Simulation {
  const basket = basketOf(hole);
  const remaining = distance(lie, basket);
  if (sim.outcome === "holed" || remaining > 20 || remaining <= 5 * FT) return sim;

  const aim = settings.aim * RAD;
  const direct = headingTo(lie, basket);
  const error = Math.abs(Math.atan2(Math.sin(aim - direct), Math.cos(aim - direct)));
  const aligned = preview.outcome === "holed" || error <= 8 * RAD ||
    (remaining <= 10 && Math.sin(Math.min(error, Math.PI / 2)) * remaining <= 1 && error < Math.PI / 2);
  if (!aligned) return sim;

  if (remaining > 10) {
    const reference = clamp(12 + remaining * 0.65, 15, 50);
    if (Math.abs(settings.velocity / reference - 1) > 0.18) return sim;
  }

  const chance = remaining <= 10
    ? clamp(0.82 + rating / 6000, 0.88, 0.995)
    : clamp(0.55 + rating / 2800, 0.62, 0.96);
  if (rand() >= chance) return sim;

  const start = getStraddle(hole, lie, settings)?.release ?? lie;
  const heading = headingTo(start, basket);
  const lift = windLift(wind, heading), tilt = noseTilt(settings);
  // Headwinds and nose-up putts tend to miss high; tailwinds and nose-down putts miss low.
  const roll = clamp(rand() - (lift + tilt) * 0.08, 0, 0.999);
  const raised = basketLift(hole);
  const part: BasketPart = roll < 0.3 ? "band" : roll < 0.6 ? "basket" : roll < 0.85 || raised ? "chains" : "pole";
  const dx = Math.sin(heading), dz = Math.cos(heading);
  const at = (back: number, lateral: number): Point => ({
    x: basket.x - dx * back + dz * lateral,
    z: basket.z - dz * back - dx * lateral,
  });

  const s = BASKET_SCALE;
  const y = (part === "band" ? 1.2 : part === "basket" ? 0.62 : part === "chains" ? clamp(0.96 + (lift + tilt) * 0.06, 0.8, 1.1) : 0.32) * s + raised;
  const radius = (part === "band" ? 0.33 : part === "basket" ? 0.31 : part === "chains" ? 0.26 : 0.025) * s;
  const lateral = part === "pole" ? 0 : side * radius * (part === "chains" ? 0.8 : 0.35);
  const back = Math.sqrt(radius * radius - lateral * lateral);
  const contact = at(back, lateral);
  const impact = at(back + 0.27 * BASKET_DISC_SCALE, lateral);
  const travel = distance(start, impact);
  if (travel < 0.3 || (impact.x - start.x) * dx + (impact.z - start.z) * dz <= 0) return sim;

  const bounds = holeBounds(hole);
  const bounce = 0.1 + rand() * 0.25;
  let rest: Point | null = null;
  for (const direction of [side, -side]) {
    const candidate = at(basketClearance(hole) + 0.05 + bounce, direction * (0.35 + bounce));
    const blocked = hole.water.some((w) => inWater(candidate, w, 0.2)) ||
      hole.trees.some((t) => distance(candidate, t) < treeShape(t.scale, t.pine, t).trunk + 0.3) ||
      candidate.x < bounds.minX || candidate.x > bounds.maxX ||
      candidate.z < bounds.minZ || candidate.z > bounds.maxZ;
    if (!blocked) {
      rest = candidate;
      break;
    }
  }
  if (!rest) return sim;

  const dt = sim.dt;
  const under = getLowBranches(hole, lie, settings);
  const startY = under?.height ?? 1.5;
  const speed = clamp(settings.velocity * MPH, remaining > 10 ? 10 : 5, remaining > 10 ? 16 : 12);
  const count = Math.max(2, Math.ceil(Math.max(0.3, travel / speed) / dt));
  const arc = (remaining <= 10 ? 0.06 + remaining * 0.025 : 0.25 + remaining * 0.025)
    + clamp(settings.launch, -10, 30) * 0.005 + windArc(wind, heading, remaining);
  const lifted = Math.max(0.02, arc * (1 + tilt * 0.35) + raised * 0.08);
  const frames: Frame[] = [];
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    const p = u * (1.08 - 0.08 * u);
    const height = startY * (1 - p) + y * p + 4 * lifted * p * (1 - p);
    frames.push({
      x: start.x + (impact.x - start.x) * p,
      y: under ? underBranchHeight(height, travel * p, under) : height,
      z: start.z + (impact.z - start.z) * p,
      bank: settings.hyzer * RAD * (settings.style === "backhand" ? 1 : -1) * 0.5 * (1 - p),
      nose: settings.nose * RAD + tilt * 0.12 * p,
      heading,
    });
  }

  const hitsBasketSign = (from: Frame, to: Frame) => {
    const hit = hitSponsorSign(hole, from, { ...to, y: to.y + terrainHeight(hole, to) });
    return Boolean(hit && !sponsorSigns(hole)[hit.index].basket);
  };
  const blocked = frames.some((f, i) => {
    const world = { ...f, y: f.y + terrainHeight(hole, f) };
    return hitsCeiling(hole, world) || hitsBrush(hole, world) || nearbyTrees(hole, f.x, f.z).some((j) => hitsTree(hole, hole.trees[j], world)) ||
      (i > 0 && hitsBasketSign(frames[i - 1], f));
  });
  if (blocked) return sim;

  const hitIndex = frames.length - 1;
  const outHeading = headingTo(impact, rest);
  const fallCount = Math.ceil(Math.max(part === "pole" ? 0.3 : 0.5, raised ? Math.sqrt(2 * y / 9.81) : 0) / dt);
  const hop = (part === "band" ? 0.22 : part === "chains" ? 0.16 : part === "basket" ? 0.08 : 0.04) * (1 + tilt * 0.6 + lift * 0.2);
  for (let i = 1; i <= fallCount; i++) {
    const u = i / fallCount;
    const p = 1 - (1 - u) * (1 - u);
    frames.push({
      x: impact.x + (rest.x - impact.x) * p,
      y: y * (1 - u * u) + 0.04 * u * u + hop * 4 * u * (1 - u),
      z: impact.z + (rest.z - impact.z) * p,
      bank: side * 0.5 * Math.sin(Math.PI * u),
      nose: (settings.nose * RAD + tilt * 0.4) * (1 - u),
      heading: outHeading,
    });
  }
  for (let i = hitIndex + 1; i < frames.length; i++) {
    const f = frames[i];
    if (hitsBasketSign(frames[i - 1], f)) return sim;
  }
  const settle = Math.ceil(0.2 / dt);
  for (let i = 1; i <= settle; i++) {
    frames.push({
      x: rest.x, y: 0.04 + 0.08 * Math.sin(Math.PI * i / settle), z: rest.z,
      bank: 0, nose: 0, heading: outHeading,
    });
  }

  const text = {
    band: "Hit the band and missed.",
    basket: "Hit the basket low and missed.",
    chains: "Hit the chains and bounced out.",
    pole: "Hit the pole and missed.",
  }[part];
  const result: Simulation = {
    ...sim,
    frames,
    outcome: "landed",
    rest,
    next: { ...rest },
    treeHits: 0,
    carried: distance(lie, rest),
    message: `${text} Landed ${Math.round(distance(rest, basket) / FT)} ft from the basket.`,
    basketHit: { part, frame: hitIndex, x: contact.x, y, z: contact.z },
    ...(part === "chains" ? { chainHit: { frame: hitIndex, heading, lateral, strength: 0.8 } } : {}),
  };
  delete result.tombstone;
  return result;
}

export function closePuttMiss(...args: Parameters<typeof flatClosePuttMiss>): Simulation {
  const result = flatClosePuttMiss(...args);
  const [hole, start, , sim] = args;
  if (!hasTerrain(hole) || result === sim) return result;
  const basket = basketOf(hole);
  const from = terrainHeight(hole, start), to = terrainHeight(hole, basket);
  const d = Math.max(0.001, distance(start, basket));
  return {
    ...result,
    frames: result.frames.map((f, i) => {
      const u = clamp(distance(start, f) / d, 0, 1);
      const base = result.basketHit && i > result.basketHit.frame
        ? terrainHeight(hole, f)
        : Math.max(terrainHeight(hole, f), from + (to - from) * u);
      return { ...f, y: f.y + base };
    }),
    basketHit: result.basketHit ? { ...result.basketHit, y: result.basketHit.y + to } : undefined,
  };
}
