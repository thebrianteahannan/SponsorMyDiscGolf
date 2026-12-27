import { basketOf, distance, headingTo, pathDistance, segmentDistance, type Hole, type Point } from "./holes";
import type { Simulation, ThrowSettings, Wind } from "./physics";
import { limitThrow } from "./skillThrows";
import type { PlayerSkill } from "./skills";
import { getLowBranches } from "./lowBranches";
import type { ThrowType } from "./shortGame";

export type ThrowTypeRecommendation = { type: ThrowType; reason: string };

let cache: {
  hole: Hole; lie: Point; wind: Wind; skill: PlayerSkill; key: string;
  result: ThrowTypeRecommendation;
} | null = null;

export function recommendThrowType(
  hole: Hole, lie: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill,
): ThrowTypeRecommendation {
  const key = JSON.stringify([settings.discId, settings.stability, settings.style, settings.straddle]);
  if (cache && cache.hole === hole && cache.lie === lie && cache.wind === wind && cache.skill === skill && cache.key === key) {
    return cache.result;
  }

  const basket = basketOf(hole);
  const remaining = distance(lie, basket);
  const save = (result: ThrowTypeRecommendation) => {
    cache = { hole, lie, wind, skill, key, result };
    return result;
  };
  if (remaining <= 15) {
    return save({ type: "air", reason: "You're close to the basket, where an air throw gives you the most control." });
  }

  const basketAim = headingTo(lie, basket) * 180 / Math.PI;
  const headings = [basketAim];
  let nearest = Infinity;
  let segment = 0;
  for (let i = 0; i < hole.path.length - 1; i++) {
    const d = segmentDistance(lie, hole.path[i], hole.path[i + 1]);
    if (d < nearest) {
      nearest = d;
      segment = i;
    }
  }
  for (let i = segment + 1; i < hole.path.length - 1; i++) {
    if (distance(lie, hole.path[i]) < 10) continue;
    const aim = headingTo(lie, hole.path[i]) * 180 / Math.PI;
    if (Math.abs(((aim - basketAim + 540) % 360) - 180) > 5) headings.push(aim);
    break;
  }

  const low = Boolean(hole.canopy) || Boolean(getLowBranches(hole, lie, { ...settings, aim: basketAim }));
  const shapes = {
    air: low ? { launch: 0, hyzer: -3, nose: 0 } : { launch: 8, hyzer: -5, nose: 2 },
    roller: { launch: -8, hyzer: 40, nose: 0 },
    skip: { launch: 2, hyzer: -10, nose: 0 },
  };
  const velocities = remaining <= 60 ? [15, 25, 35, 45, 56] : [30, 42, 50, 56.25, 64];
  const best = {} as Record<ThrowType, { score: number; sim: Simulation }>;

  for (const type of ["air", "roller", "skip"] as const) {
    for (const heading of headings) {
      for (const offset of [-16, -8, 0, 8, 16]) {
        for (const velocity of velocities) {
          const candidate: ThrowSettings = {
            ...settings,
            ...shapes[type],
            needsDisc: false,
            throwType: type,
            puttType: undefined,
            flightScale: undefined,
            skillResult: undefined,
            aim: ((heading + offset + 540) % 360) - 180,
            velocity,
          };
          const sim = limitThrow(hole, lie, candidate, wind, skill).sim;
          const end = sim.outcome === "holed" ? basket : sim.next;
          let score = distance(end, basket) + sim.treeHits * 25;
          if (sim.outcome === "water" || sim.outcome === "ob") score += 1000;
          const center = pathDistance(end, hole.path);
          if (center > hole.fairwayWidth / 2) score += (center - hole.fairwayWidth / 2) * 1.5;
          score += Math.max(0, velocity - 56.25) * 0.8;
          if (!best[type] || score < best[type].score) best[type] = { score, sim };
        }
      }
    }
  }

  // Air throws are easier to control, so ground throws need a clear advantage.
  let type: ThrowType = "air";
  let bestScore = best.air.score;
  for (const alternative of ["skip", "roller"] as const) {
    const score = best[alternative].score + (alternative === "roller" ? 8 : 6);
    if (score < bestScore) {
      type = alternative;
      bestScore = score;
    }
  }

  let reason: string;
  if (type === "air") {
    reason = best.air.sim.treeHits === 0
      ? "An air throw with this disc gives you a clear, controlled path toward the basket."
      : "An air throw with this disc is the best of the three throws for the current conditions.";
  } else if (type === "roller") {
    reason = low
      ? "A roller stays low beneath the branches and gets you closer with this disc."
      : "A roller gets you closer to the basket with this disc in the current conditions.";
  } else {
    reason = low
      ? "A skip throw stays low beneath the branches and continues toward the basket."
      : "A skip throw gets you closer to the basket with this disc in the current conditions.";
  }
  return save({ type, reason });
}
