import { BASKET_SCALE, FT, MPH, scaledMove, basketOf, clamp, distance, headingTo, holeBounds, inWater, type Hole, type Point } from "./holes";
import { hitsCeiling, terrainHeight } from "./terrain"; import { basketClearance, basketLift, hitsBasketSupport } from "./raisedBasket";
import { canopyRadius, nearbyTrees, treeShape } from "./treeCollision"; import { bounceOffSign, hitSponsorSign, obstacleMessage } from "./sponsorSigns"; import { groundDrag, hitsBrush, inBush } from "./courseDressing";
import { planUpshot, upshotPoint } from "./upshots";
import { isPutting, realisticPutt } from "./puttingFlight"; import { windLiftForce, withChainCatch } from "./chainCatch";
import { intentionalRoller, startRoller, stepRoller, type Roller } from "./rollers";
import { isTombstone } from "./tombstones"; import { skipLanding } from "./skips"; import { checkMandos } from "./mandos";
import type { SpinDye } from "../spinDye"; import { getStraddle, type StraddleChoice } from "./straddle"; import { getLowBranches } from "./lowBranches";

export type DiscType = "Putter" | "Approach" | "Midrange" | "Fairway" | "Driver";
export type Stability = "understable" | "stock" | "overstable";
export type Flight = { speed: number; glide: number; turn: number; fade: number };
export type Disc = { id: string; type: DiscType; color: string; flight: Flight };

export const DISCS: Disc[] = [
  { id: "putter", type: "Putter", color: "#f4f1ea", flight: { speed: 2, glide: 3, turn: 0, fade: 1 } },
  { id: "putter-glide", type: "Putter", color: "#f4f1ea", flight: { speed: 3, glide: 4, turn: -1, fade: 1 } },
  { id: "approach", type: "Approach", color: "#ff8a3d", flight: { speed: 3, glide: 3, turn: 0, fade: 2 } },
  { id: "approach-straight", type: "Approach", color: "#ff8a3d", flight: { speed: 4, glide: 4, turn: -1, fade: 1 } },
  { id: "midrange", type: "Midrange", color: "#3dff6e", flight: { speed: 5, glide: 5, turn: -1, fade: 1 } },
  { id: "midrange-glide", type: "Midrange", color: "#3dff6e", flight: { speed: 5, glide: 6, turn: -2, fade: 1 } },
  { id: "fairway", type: "Fairway", color: "#4cc9f0", flight: { speed: 7, glide: 5, turn: -1, fade: 2 } },
  { id: "fairway-fast", type: "Fairway", color: "#4cc9f0", flight: { speed: 9, glide: 5, turn: -2, fade: 2 } },
  { id: "driver", type: "Driver", color: "#ffd23f", flight: { speed: 12, glide: 5, turn: -1, fade: 2 } },
  { id: "driver-fast", type: "Driver", color: "#ffd23f", flight: { speed: 13, glide: 6, turn: -2, fade: 2 } },
];

export function flightFor(disc: Disc, stability: Stability): Flight {
  const f = { ...disc.flight };
  if (stability === "understable") {
    f.turn = clamp(f.turn - 2, -5, 1);
    f.fade = clamp(f.fade - 1, 0, 5);
  } else if (stability === "overstable") {
    f.turn = clamp(f.turn + 2, -5, 1);
    f.fade = clamp(f.fade + 1, 0, 5);
  }
  return f;
}

export function flightLabel(f: Flight) {
  return `${f.speed} / ${f.glide} / ${f.turn} / ${f.fade}`;
}

export type ThrowStyle = "backhand" | "forehand";
export type ThrowSettings = {
  discId: string; needsDisc?: boolean; linedUp?: boolean; sandbag?: boolean; dirt?: boolean;
  stability: Stability;
  /** Degrees; positive aims right. */
  aim: number;
  launch: number;
  /** Degrees; negative is hyzer, positive is anhyzer. */
  hyzer: number;
  /** Degrees; positive is nose up. */
  nose: number;
  /** mph */
  velocity: number;
  /** 0 to 100 */
  spin: number;
  style: ThrowStyle;
  puttType?: "short" | "long" | "jump" | "step"; throwType?: "air" | "roller" | "skip";
  skillResult?: { make: boolean; miss: number; angle: number };
  dye?: SpinDye; flightScale?: number; straddle?: StraddleChoice; puttingStance?: "stagger" | "straddle" | "turbo"; puttingRelease?: "push" | "spin";
};

/** Wind vector in m/s, pointing where the air is moving. */
export type Wind = { x: number; z: number };

export type Frame = { x: number; y: number; z: number; bank: number; nose: number; heading: number; tombstone?: boolean };
export type Outcome = "landed" | "holed" | "water" | "ob";
export type Simulation = {
  frames: Frame[];
  dt: number;
  outcome: Outcome;
  rest: Point;
  next: Point;
  treeHits: number;
  carried: number;
  message: string;
  tombstone?: boolean; basketHit?: import("./closePuttMiss").BasketHit; chainHit?: import("./chainCatch").ChainHit; misfire?: { rating: number; chance: number; reason: string }; stuck?: import("./stuckDisc").StuckDisc; mando?: boolean; lightning?: import("./lightning").Lightning; animal?: import("./animals").AnimalStrike;
};

const RAD = Math.PI / 180;
const STEP = 1 / 60;

export function randomWind(rand = Math.random): Wind {
  const speed = Math.round(rand() * 12) * MPH;
  const angle = rand() * Math.PI * 2;
  return { x: Math.sin(angle) * speed, z: Math.cos(angle) * speed };
}

export function describeWind(w: Wind, aim: number) {
  const a = aim * RAD;
  const forward = w.x * Math.sin(a) + w.z * Math.cos(a);
  const right = w.x * Math.cos(a) - w.z * Math.sin(a);
  const speed = Math.round(Math.hypot(w.x, w.z) / MPH);
  const parts: string[] = [];
  if (Math.abs(forward) / MPH >= 1.5) parts.push(forward > 0 ? "Tailwind" : "Headwind");
  if (Math.abs(right) / MPH >= 1.5) parts.push(right > 0 ? "Left to right" : "Right to left");
  return {
    speed,
    forward,
    right,
    label: speed === 0 ? "Calm" : parts.join(" · ") || "Light wind",
    /** Screen rotation; 0 means the arrow points up. */
    arrow: (Math.atan2(right, forward) * 180) / Math.PI,
  };
}

export { treeShape } from "./treeCollision";

export function simulateThrow(hole: Hole, start: Point, settings: ThrowSettings, wind: Wind): Simulation {
  const flight = simulateFlight(hole, start, settings, wind);
  const sim = settings.throwType === "skip" ? skipLanding(hole, start, settings, flight) : flight; const disc = DISCS.find((d) => d.id === settings.discId) ?? DISCS[0];
  return checkMandos(hole, start, isPutting(distance(start, basketOf(hole)), settings, disc.type)
    ? realisticPutt(hole, start, settings, sim, wind)
    : withChainCatch(hole, start, settings, sim, wind));
}

function simulateFlight(hole: Hole, start: Point, settings: ThrowSettings, wind: Wind): Simulation {
  const disc = DISCS.find((d) => d.id === settings.discId) ?? DISCS[0];
  const f = flightFor(disc, settings.stability);
  const hand = settings.style === "backhand" ? 1 : -1;
  const aim = settings.aim * RAD;
  const launch = settings.launch * RAD;
  const v0 = settings.velocity * MPH;
  const release = getStraddle(hole, start, settings)?.release ?? start;
  const under = getLowBranches(hole, start, settings); let x = release.x, y = (under?.height ?? 1.5) + terrainHeight(hole, release), z = release.z;
  let vx = Math.sin(aim) * Math.cos(launch) * v0;
  let vy = Math.sin(launch) * v0;
  let vz = Math.cos(aim) * Math.cos(launch) * v0;
  let bank = settings.hyzer * RAD * hand;
  let nose = settings.nose * RAD;
  const spin = clamp(settings.spin / 100, 0.1, 1);
  const rated = 10 + f.speed * 1.35;
  const basket = basketOf(hole), basketBase = terrainHeight(hole, basket) + basketLift(hole);
  const bounds = holeBounds(hole);
  const startDistance = distance(start, basket);
  const startFeet = startDistance / FT;
  // Short putts are very forgiving; assistance tapers off toward the edge of Circle 1.
  const puttAssist = startFeet <= 20.0001 ? 1 : clamp((33 - startFeet) / 13, 0, 1);
  const basketHeading = headingTo(start, basket);
  const aimError = Math.abs(Math.atan2(Math.sin(aim - basketHeading), Math.cos(aim - basketHeading)));
  const assistedPutt =
    !settings.skillResult && settings.throwType !== "roller" && settings.throwType !== "skip" &&
    puttAssist > 0 &&
    (disc.type === "Putter" || disc.type === "Approach") &&
    aimError <= 12 * puttAssist * RAD &&
    Math.abs(settings.hyzer) <= 30 &&
    settings.launch >= -10 && settings.launch <= 30 &&
    settings.velocity >= Math.max(3, startFeet * 0.45) &&
    settings.velocity <= 50;
  const upshot = intentionalRoller(settings) ? null : planUpshot(hole, start, settings, wind, disc.type);
  let roller: Roller | null = null;
  let tombstone = false, maxHeight = y - terrainHeight(hole, release);
  let rolled = 0;
  const frames: Frame[] = [];
  let treeHits = 0;
  let cooldown = 0;
  let outcome: Outcome = "landed";
  let landed = false;
  let groundTime = 0;
  let message = "";
  const hitTrees = new Set<number>();

  const record = () => {
    frames.push({
      x, y, z,
      bank: tombstone ? bank + (Math.sign(bank) * Math.PI / 2 - bank) * clamp(groundTime / 0.15, 0, 1)
        : landed && !roller ? bank * Math.max(0, 1 - groundTime / 0.3) : bank,
      nose: landed ? 0 : nose,
      heading: Math.hypot(vx, vz) > 0.2 ? Math.atan2(vx, vz) : (frames[frames.length - 1]?.heading ?? aim),
      ...(tombstone ? { tombstone: true } : {}),
    });
    const frame = frames[frames.length - 1];
    if (tombstone) frame.y = terrainHeight(hole, frame) + 0.27 - 0.16 * clamp(groundTime / 0.15, 0, 1);
  };
  record();

  for (let i = 1; i <= 60 * 15; i++) {
    const t = i * STEP;
    if (!landed) {
      const ax = vx - wind.x;
      const ay = vy;
      const az = vz - wind.z;
      const air = Math.max(0.01, Math.hypot(ax, ay, az));
      const horizontal = Math.max(0.01, Math.hypot(ax, az));
      const flightAngle = Math.atan2(ay, horizontal);
      const attack = clamp(nose - flightAngle, -0.6, 0.8);

      // High-speed turn and low-speed fade. Headwinds increase airspeed.
      const ratio = air / rated;
      const high = clamp((ratio - 0.48) / 0.65, 0, 1.35);
      const low = clamp((0.82 - ratio) / 0.65, 0, 1);
      const spinStability = 1.35 - spin * 0.45;
      const turnForce = (-f.turn * 0.09 + 0.01) * high * high;
      const fadeForce = (0.12 + f.fade * 0.14) * low;
      const wobble = settings.style === "forehand" ? 1.08 : 1;
      bank += hand * (turnForce - fadeForce) * spinStability * wobble * STEP;
      // Extreme angles tend to continue falling toward the ground.
      if (Math.abs(bank) > 0.65) bank += Math.sign(bank) * 0.35 * STEP;
      bank = clamp(bank, -1.35, 1.35);
      nose += (0.035 + Math.max(0, nose) * 0.04) * STEP;

      const liftCoefficient = (0.78 + f.glide * 0.085) * (1 + attack * 0.85);
      const lift = clamp(9.81 * liftCoefficient * (air * air) / (air * air + 150), -5, 16);
      const dragCoefficient =
        (0.0038 + (13 - f.speed) * 0.00030) *
        (1 + Math.abs(attack) * 0.85 + Math.max(0, nose) * 0.8) *
        (f.speed >= 10 && air < 12 ? 1.15 : 1);
      const drag = dragCoefficient * air;

      // Lateral force is perpendicular to the direction of travel.
      const travel = Math.max(0.01, Math.hypot(vx, vz));
      const rx = vz / travel;
      const rz = -vx / travel;
      const lateral = lift * Math.sin(bank);
      let fx = -drag * ax + rx * lateral;
      let fz = -drag * az + rz * lateral;
      let fy = -9.81 + lift * Math.cos(bank) - drag * ay * 0.35;

      // Air moving across the disc also carries it.
      fx += wind.x * 0.12;
      fz += wind.z * 0.12; fy += windLiftForce(wind, vx, vz);
      if (air < 3) {
        fx = wind.x * 0.2;
        fz = wind.z * 0.2;
        fy = -9.81;
      }

      vx += fx * STEP; vy += fy * STEP; vz += fz * STEP;

      if (assistedPutt && treeHits === 0) {
        const dx = basket.x - x;
        const dy = basketBase + 0.92 * BASKET_SCALE - y;
        const dz = basket.z - z;
        const remaining = Math.hypot(dx, dy, dz);
        const progress = clamp(1 - Math.hypot(dx, dz) / Math.max(startDistance, 0.01), 0, 1);
        const speed = Math.max(Math.hypot(vx, vy, vz), 6);
        const strength = puttAssist * puttAssist;
        const blend = 1 - Math.exp(-(5 + 15 * progress) * strength * STEP);
        if (remaining > 0.001) {
          vx += ((dx / remaining) * speed - vx) * blend;
          vy += ((dy / remaining) * speed - vy) * blend;
          vz += ((dz / remaining) * speed - vz) * blend;
        }
      }

      const from = { x, z }; if (upshot && treeHits === 0) {
        const p = upshotPoint(release, under ? { ...upshot, startHeight: under.height, under } : upshot, t);
        const py = p.y + terrainHeight(hole, p);
        vx = (p.x - x) / STEP;
        vy = (py - y) / STEP;
        vz = (p.z - z) / STEP;
        x = p.x;
        y = py;
        z = p.z;
      } else {
        const move = scaledMove(vx * STEP, vz * STEP, aim, settings.flightScale);
        x += move[0]; y += vy * STEP; z += move[1];
      }

      cooldown -= STEP;
      const sign = bounceOffSign(hole, from, x, y, z, vx, vz);
      if (sign) { if (!hitTrees.has(sign.id)) { hitTrees.add(sign.id); treeHits++; } ({ x, z, vx, vz } = sign); bank *= 0.5; }
      if ((hole.canopy && hitsCeiling(hole, { x, y, z })) || hitsBrush(hole, { x, y, z })) {
        if (!hitTrees.has(-1)) { hitTrees.add(-1); treeHits++; }
        const slow = Math.exp(-7.5 * STEP);
        vx *= slow; vz *= slow;
        vy -= 5 * STEP;
      }
      for (const j of nearbyTrees(hole, x, z)) {
        const tree = hole.trees[j];
        const dx = x - tree.x, dz = z - tree.z;
        if (Math.abs(dx) > 8 || Math.abs(dz) > 8) {
          if (tree.kind !== "overhanging" || Math.hypot(dx, dz) > 3.6 * tree.scale) continue;
        }
        const shape = treeShape(tree.scale, tree.pine, tree);
        const d = Math.hypot(dx, dz);
        const ty = y - terrainHeight(hole, tree);
        const trunk = ty < shape.canopyY && d < shape.trunk + 0.12;
        const cy = (ty - shape.canopyY) / shape.canopyH;
        const canopy = Math.abs(cy) < 1 && d < canopyRadius(tree, cy, shape);
        if (trunk || canopy) {
          if (!hitTrees.has(j)) {
            hitTrees.add(j);
            treeHits++;
          }
          if (trunk && cooldown <= 0) {
            const nx = d > 0.001 ? dx / d : -vx / Math.max(0.01, Math.hypot(vx, vz));
            const nz = d > 0.001 ? dz / d : -vz / Math.max(0.01, Math.hypot(vx, vz));
            const dot = vx * nx + vz * nz;
            if (dot < 0) {
              vx = (vx - 2 * dot * nx) * 0.18;
              vz = (vz - 2 * dot * nz) * 0.18;
            }
            x = tree.x + nx * (shape.trunk + 0.14);
            z = tree.z + nz * (shape.trunk + 0.14);
            cooldown = 0.15;
            bank *= 0.5;
          } else if (canopy) {
            const slow = Math.exp(-7.5 * STEP);
            vx *= slow;
            vz *= slow;
            vy -= 5 * STEP;
          }
        }
      }

      const bx = x - basket.x, bz = z - basket.z;
      const bd = Math.hypot(bx, bz);
      const s = BASKET_SCALE;
      const guided = upshot !== null && treeHits === 0;
      if (guided && upshot.make && t >= upshot.duration) {
        outcome = "holed";
        x = basket.x;
        z = basket.z;
        y = basketBase + 0.72 * s;
        bank = 0;
        record();
        break;
      } else if (!guided && bd < 0.43 * s && y - basketBase >= 0.5 * s && y - basketBase <= 1.25 * s) {
        const speed = Math.hypot(vx, vy, vz);
        // Very fast, steeply tilted discs can spit out.
        if (speed > 27 && Math.abs(bank) > 0.7) {
          vx *= -0.15;
          vz *= -0.15;
          x = basket.x + (bx / Math.max(bd, 0.01)) * (0.46 * s);
          z = basket.z + (bz / Math.max(bd, 0.01)) * (0.46 * s);
          message = "The disc hit the basket and bounced away.";
        } else {
          outcome = "holed";
          x = basket.x;
          z = basket.z;
          y = basketBase + 0.72 * s;
          bank = 0;
          record();
          break;
        }
      } else if (!guided && hitsBasketSupport(hole, bd, y - basketBase)) {
        vx *= -0.2;
        vz *= -0.2;
      }

      const ground = terrainHeight(hole, { x, z });
      maxHeight = Math.max(maxHeight, y - ground);
      if (y <= ground + 0.04) {
        y = ground + 0.04;
        landed = true;
        if (hole.water.some((w) => inWater({ x, z }, w))) {
          outcome = "water";
          record();
          break;
        }
        if (isTombstone(hole, { x, z }, bank, maxHeight, settings, Boolean(upshot) || assistedPutt)) {
          tombstone = true;
          vx = vy = vz = 0;
          record();
          continue;
        }
        roller = startRoller(x, y - ground, z, vx, vz, bank, settings, guided || assistedPutt);
        vy = 0;
        // Putters and approach discs sit down; faster discs skip farther.
        const skip = guided ? 0 : 0.12 + f.speed * 0.025;
        vx *= skip;
        vz *= skip;
      }
    } else if (tombstone) {
      groundTime += STEP;
      if (groundTime >= 0.15) {
        record();
        break;
      }
    } else if (roller) {
      const previousX = x, previousZ = z;
      const hit = stepRoller(roller, hole, settings, f, STEP);
      x = roller.x;
      y = roller.y + terrainHeight(hole, roller);
      z = roller.z;
      bank = roller.bank;
      nose = 0;
      vx = Math.sin(roller.heading) * roller.speed;
      vz = Math.cos(roller.heading) * roller.speed;
      rolled += Math.hypot(x - previousX, z - previousZ);
      if (hit.treeHit !== null && !hitTrees.has(hit.treeHit)) {
        hitTrees.add(hit.treeHit);
        treeHits++;
      }
      if (hole.water.some((w) => inWater({ x, z }, w))) {
        outcome = "water";
        record();
        break;
      }
      if (roller.done) {
        record();
        break;
      }
    } else {
      groundTime += STEP;
      const slow = Math.exp(-groundDrag(hole, { x, z }) * STEP);
      vx *= slow;
      vz *= slow;
        const [moveX, moveZ] = scaledMove(vx * STEP, vz * STEP, aim, settings.flightScale);
        const nx = x + moveX, nz = z + moveZ;
      const blocked = hole.trees.some((tr) => Math.hypot(nx - tr.x, nz - tr.z) < treeShape(tr.scale, tr.pine, tr).trunk) || inBush(hole, { x: nx, z: nz }) || hitSponsorSign(hole, { x, z }, { x: nx, y, z: nz }) !== null;
      if (!blocked) {
        x = nx;
        z = nz;
        if (hole.terrain) y = terrainHeight(hole, { x, z }) + 0.04;
      }
      if (hole.water.some((w) => inWater({ x, z }, w))) {
        outcome = "water";
        record();
        break;
      }
      if (groundTime > 0.8 || Math.hypot(vx, vz) < 0.15) {
        record();
        break;
      }
    }

    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) {
      outcome = "ob";
      record();
      break;
    }
    if (i % 2 === 0) record();
    if (t >= 15) record();
  }

  const rest = { x, z };
  const last = frames[frames.length - 1];
  if (!last || last.x !== x || last.z !== z || last.y !== y) record();

  let next = rest;
  if (outcome === "water" || outcome === "ob") {
    next = { ...start };
    message = outcome === "water"
      ? "Water hazard. One penalty stroke; throw again from your previous lie."
      : "Out of bounds. One penalty stroke; throw again from your previous lie.";
  } else if (outcome === "holed") {
    message = "The disc is in the basket!";
  } else {
    // Keep the next lie clear of the basket itself.
    const bd = distance(rest, basket);
    if (bd < basketClearance(hole)) {
      const h = bd > 0.001 ? headingTo(basket, rest) : aim + Math.PI;
      next = { x: basket.x + Math.sin(h) * basketClearance(hole), z: basket.z + Math.cos(h) * basketClearance(hole) };
    }
    if (!message && tombstone) {
      message = `Tombstone! The disc stuck upright in the ground ${Math.round(distance(next, basket) / FT)} ft from the basket.`;
    }
    if (!message) {
      message = treeHits
        ? `${obstacleMessage(hitTrees, treeHits)} ${Math.round(distance(next, basket) / FT)} ft to the basket.`
        : roller
          ? `Rolled ${Math.round(rolled / FT)} ft. ${Math.round(distance(next, basket) / FT)} ft to the basket.`
          : `Landed ${Math.round(distance(next, basket) / FT)} ft from the basket.`;
    }
  }
  return { frames, dt: STEP * 2, outcome, rest, next, treeHits, carried: distance(start, rest), message, ...(tombstone && outcome === "landed" ? { tombstone: true } : {}) };
}

/** Find a level putt that reaches the basket, if one exists. */
export function solvePutt(hole: Hole, start: Point, current: ThrowSettings, wind: Wind): ThrowSettings {
  const basket = basketOf(hole);
  const d = distance(start, basket);
  const aim = headingTo(start, basket) / RAD;
  const base: ThrowSettings = {
    ...current,
    ...(current.throwType ? { throwType: undefined } : {}), discId: "putter",
    stability: "stock",
    aim,
    launch: d < 8 ? 0 : 3,
    hyzer: 0,
    nose: 2,
    spin: 70,
  };
  let best = base;
  let bestScore = Infinity;
  const offsets = d < 4 ? [0, -4, 4, -8, 8] : [0, -2, 2, -4, 4, -7, 7, -10, 10];
  // Choose a comfortable speed in the middle of the successful short-putt range.
  const minimumVelocity = d <= 20 * FT + 0.0001 ? Math.max(3, Math.round((d / FT) * 1.1)) : 3;
  for (const offset of offsets) {
    for (let velocity = minimumVelocity; velocity <= 36; velocity += 0.5) {
      const candidate = { ...base, aim: aim + offset, velocity };
      const sim = simulateThrow(hole, start, candidate, wind);
      if (sim.outcome === "holed") return candidate;
      let closest = Infinity;
      for (const fr of sim.frames) {
        closest = Math.min(closest, Math.hypot(fr.x - basket.x, fr.z - basket.z, fr.y - terrainHeight(hole, basket) - basketLift(hole) - 0.9 * BASKET_SCALE));
      }
      if (closest < bestScore) {
        bestScore = closest;
        best = candidate;
      }
    }
    if (bestScore < 0.3) break;
  }
  return best;
}
