import { BASKET_SCALE, MPH, basketOf, clamp, distance, headingTo, type Hole, type Point } from "./holes";
import type { Frame, Simulation, ThrowSettings } from "./physics";
import { hasTerrain, hitsCeiling, terrainHeight } from "./terrain";
import { hitsTree, nearbyTrees } from "./treeCollision";
import { getStraddle } from "./straddle";
import { getLowBranches, underBranchHeight } from "./lowBranches";

export function isPutting(remaining: number, settings: ThrowSettings | undefined, discType: string | undefined) {
  if (settings?.throwType === "roller" || settings?.throwType === "skip") return false;
  if (remaining > 10 && remaining <= 60 && settings?.puttType) {
    return settings.puttType !== "short";
  }
  return remaining <= 10 && (discType === "Putter" || discType === "Approach");
}

// A made putt flies directly into the chains, stops there, and drops into the basket.
export function realisticPutt(hole: Hole, start: Point, settings: ThrowSettings, sim: Simulation): Simulation {
  if (sim.outcome !== "holed") return sim;
  const lie = start;
  start = getStraddle(hole, start, settings)?.release ?? start;
  const basket = basketOf(hole);
  const d = distance(start, basket);
  const heading = headingTo(start, basket);
  const dx = Math.sin(heading), dz = Math.cos(heading);
  const dt = sim.dt;
  const smooth = (u: number) => u * u * (3 - 2 * u);
  let frames: Frame[];

  if (sim.treeHits === 0 && d > 0.5) {
    const travel = Math.max(0, d - 0.32 * BASKET_SCALE);
    const speed = clamp(settings.velocity * MPH, d > 10 ? 10 : 5, d > 10 ? 16 : 12)
      * (settings.puttingRelease === "spin" ? 1.2 : 1);
    const duration = Math.max(0.3, travel / speed);
    const count = Math.max(2, Math.ceil(duration / dt));
    const under = getLowBranches(hole, lie, settings);
    const startY = under?.height ?? 1.5;
    const endY = 0.98 * BASKET_SCALE;
    const arc = ((d <= 10 ? 0.06 + d * 0.025 : 0.25 + d * 0.025)
      + clamp(settings.launch, -10, 30) * 0.005)
      * (settings.puttingStance === "turbo" ? 1.6 : 1)
      * (settings.puttingRelease === "spin" ? 0.65 : 1);
    frames = [];
    for (let i = 0; i <= count; i++) {
      const u = i / count;
      // The disc slows slightly as it approaches the chains.
      const p = u * (1.08 - 0.08 * u);
      frames.push({
        x: start.x + dx * travel * p,
        y: under
          ? underBranchHeight(startY * (1 - p) + endY * p + 4 * arc * p * (1 - p), travel * p, under)
          : startY * (1 - p) + endY * p + 4 * arc * p * (1 - p),
        z: start.z + dz * travel * p,
        bank: settings.hyzer * Math.PI / 180 * (settings.style === "backhand" ? 1 : -1) * 0.5 * (1 - p),
        nose: 2 * Math.PI / 180,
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
    const blocked = frames.some((f) => hitsCeiling(hole, f) || nearbyTrees(hole, f.x, f.z).some((j) => hitsTree(hole, hole.trees[j], f)));
    if (blocked) frames = sim.frames.slice(0, -1);
  } else {
    frames = sim.frames.slice(0, -1);
  }

  const entry = frames[frames.length - 1] ?? sim.frames[0];
  // Catch the disc in the chains before it falls into the tray.
  const catchCount = 4;
  const dropCount = 10;
  for (let i = 1; i <= catchCount; i++) {
    const u = i / catchCount;
    const p = 1 - (1 - u) * (1 - u);
    frames.push({
      ...entry,
      x: entry.x + (basket.x - entry.x) * p,
      y: entry.y,
      z: entry.z + (basket.z - entry.z) * p,
      bank: entry.bank * (1 - p),
    });
  }
  for (let i = 1; i <= dropCount; i++) {
    const u = i / dropCount;
    frames.push({
      x: basket.x,
      y: entry.y + (terrainHeight(hole, basket) + 0.72 * BASKET_SCALE - entry.y) * u * u,
      z: basket.z,
      bank: 0,
      nose: entry.nose * (1 - smooth(u)),
      heading: entry.heading,
    });
  }
  return { ...sim, frames };
}
