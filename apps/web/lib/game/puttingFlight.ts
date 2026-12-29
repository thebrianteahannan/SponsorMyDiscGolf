import { MPH, basketOf, clamp, distance, headingTo, type Hole, type Point } from "./holes";
import type { Frame, Simulation, ThrowSettings, Wind } from "./physics";
import { chainCatchFrames, chainHitFor, noseTilt, puttImpact, windArc, withChainCatch } from "./chainCatch";
import { hasTerrain, hitsCeiling, terrainHeight } from "./terrain";
import { hitsBrush } from "./courseDressing";
import { hitsTree, nearbyTrees } from "./treeCollision";
import { getStraddle } from "./straddle";
import { getLowBranches, underBranchHeight } from "./lowBranches";
import { basketLift } from "./raisedBasket";
import { hitSponsorSign } from "./sponsorSigns";

export function isPutting(remaining: number, settings: ThrowSettings | undefined, discType: string | undefined) {
  if (settings?.throwType === "roller" || settings?.throwType === "skip") return false;
  if (remaining > 10 && remaining <= 60 && settings?.puttType) {
    return settings.puttType !== "short";
  }
  return remaining <= 10 && (discType === "Putter" || discType === "Approach");
}

// A made putt flies into the chains and falls into the basket.
export function realisticPutt(hole: Hole, start: Point, settings: ThrowSettings, sim: Simulation, wind?: Wind): Simulation {
  if (sim.outcome !== "holed") return sim;
  const lie = start;
  start = getStraddle(hole, start, settings)?.release ?? start;
  const basket = basketOf(hole);
  const d = distance(start, basket);
  const heading = headingTo(start, basket);
  const dt = sim.dt;
  const impact = puttImpact(hole, start, settings, wind);
  const tilt = noseTilt(settings);
  let frames: Frame[];

  if (sim.treeHits === 0 && d > 0.5) {
    const travel = Math.max(0.1, distance(start, impact));
    const speed = clamp(settings.velocity * MPH, d > 10 ? 10 : 5, d > 10 ? 16 : 12)
      * (settings.puttingRelease === "spin" ? 1.2 : 1);
    const duration = Math.max(0.3, travel / speed);
    const count = Math.max(2, Math.ceil(duration / dt));
    const under = getLowBranches(hole, lie, settings);
    const startY = under?.height ?? 1.5;
    const lift = basketLift(hole);
    const endY = impact.y + lift;
    const arc = ((d <= 10 ? 0.06 + d * 0.025 : 0.25 + d * 0.025)
      + clamp(settings.launch, -10, 30) * 0.005)
      * (settings.puttingStance === "turbo" ? 1.6 : 1)
      * (settings.puttingRelease === "spin" ? 0.65 : 1)
      * (1 + tilt * 0.35);
    const lifted = Math.max(0.02, arc + windArc(wind, heading, d) + lift * 0.35);
    frames = [];
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      // The disc slows slightly as it approaches the chains.
      const p = u * (1.08 - 0.08 * u);
      frames.push({
        x: start.x + (impact.x - start.x) * p,
        y: under
          ? underBranchHeight(startY * (1 - p) + endY * p + 4 * lifted * p * (1 - p), travel * p, under)
          : startY * (1 - p) + endY * p + 4 * lifted * p * (1 - p),
        z: start.z + (impact.z - start.z) * p,
        bank: settings.hyzer * Math.PI / 180 * (settings.style === "backhand" ? 1 : -1) * 0.5 * (1 - p * 0.6),
        nose: settings.nose * Math.PI / 180 + tilt * 0.12 * p,
        heading,
      });
    }
    if (hasTerrain(hole)) {
      const from = terrainHeight(hole, start), to = terrainHeight(hole, basket);
      frames = frames.map((f) => {
        const u = clamp(distance(start, f) / Math.max(d, 0.001), 0, 1);
        return { ...f, y: Math.max(terrainHeight(hole, f) + 0.04, f.y + from + (to - from) * u) };
      });
    }
    const blocked = frames.some((f, i) => hitsCeiling(hole, f) || hitsBrush(hole, f) || nearbyTrees(hole, f.x, f.z).some((j) => hitsTree(hole, hole.trees[j], f)) || (i > 0 && hitSponsorSign(hole, frames[i - 1], f)));
    if (blocked) return withChainCatch(hole, start, settings, sim, wind ?? { x: 0, z: 0 });
  } else {
    return withChainCatch(hole, start, settings, sim, wind ?? { x: 0, z: 0 });
  }

  const entry = frames[frames.length - 1] ?? sim.frames[0];
  const chainHit = chainHitFor(hole, entry, Math.max(0, frames.length - 1), settings);
  frames.push(...chainCatchFrames(hole, entry, settings, dt, wind));
  return { ...sim, frames, chainHit };
}
