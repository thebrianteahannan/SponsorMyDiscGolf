import { FT, basketOf, clamp, distance, type Hole, type Point } from "./holes";
import type { Simulation, ThrowSettings, Wind } from "./physics";
import { limitThrow } from "./skillThrows";
import type { PlayerSkill } from "./skills";
import { hitsTree, nearbyTrees } from "./treeCollision";
import { hitSponsorSign } from "./sponsorSigns";
import { hitsBrush } from "./courseDressing";
import { hitsCeiling } from "./terrain";

const LOOK = 18 * FT;

function normalize(angle: number) {
  return ((angle + 180) % 360 + 360) % 360 - 180;
}

function hitAt(hole: Hole, frame: Point & { y: number }) {
  if (hitsCeiling(hole, frame) || hitsBrush(hole, frame)) return true;
  return nearbyTrees(hole, frame.x, frame.z).some((i) => hitsTree(hole, hole.trees[i], frame));
}

/** Distance to the first obstacle, or null when the throw stays clear. */
export function firstObstacle(hole: Hole, lie: Point, sim: Simulation) {
  let prev = sim.frames[0];
  for (const frame of sim.frames) {
    if (hitAt(hole, frame) || (prev && hitSponsorSign(hole, prev, frame))) return distance(lie, frame);
    prev = frame;
  }
  return sim.treeHits ? sim.carried : null;
}

function blockedEarly(hole: Hole, lie: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill) {
  const sim = limitThrow(hole, lie, settings, wind, skill).sim;
  const hit = firstObstacle(hole, lie, sim);
  return hit !== null && hit <= LOOK ? sim : null;
}

function score(hole: Hole, lie: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill, aim: number) {
  const sim = limitThrow(hole, lie, settings, wind, skill).sim;
  const hit = firstObstacle(hole, lie, sim);
  const basket = basketOf(hole);
  let value = distance(sim.outcome === "holed" ? basket : sim.next, basket);
  if (hit !== null && hit <= LOOK) value += 4000;
  else if (sim.treeHits) value += 40;
  if (sim.outcome === "water" || sim.outcome === "ob") value += 800;
  value += Math.abs(normalize(settings.aim - aim)) * 0.35;
  value -= Math.min(sim.carried, distance(lie, basket)) * 0.08;
  return value;
}

/** Find a stance and line that usually clears whatever is just in front of the lie. */
export function clearQuickThrow(
  hole: Hole, lie: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill,
  rand: () => number = Math.random,
): ThrowSettings {
  if (!blockedEarly(hole, lie, settings, wind, skill)) return settings;

  const shapes = [
    { throwType: "air" as const, launch: 0, hyzer: -3, nose: 0 },
    { throwType: "air" as const, launch: 4, hyzer: -5, nose: 1 },
    { throwType: "air" as const, launch: 8, hyzer: -5, nose: 2 },
    { throwType: "air" as const, launch: 16, hyzer: -8, nose: 3 },
  ];
  const powers = [0.55, 0.75, 1].map((part) => clamp(settings.velocity * part, 16, 56.25));
  let best = settings;
  let bestScore = score(hole, lie, settings, wind, skill, settings.aim);

  for (const offset of [0, -12, 12, -22, 22, -34, 34, -46, 46, -58, 58, -70, 70]) {
    for (const shape of shapes) {
      for (const velocity of powers) {
        const candidate: ThrowSettings = {
          ...settings,
          ...shape,
          puttType: undefined,
          skillResult: undefined,
          flightScale: undefined,
          aim: normalize(settings.aim + offset),
          velocity,
        };
        const value = score(hole, lie, candidate, wind, skill, settings.aim);
        if (value < bestScore) {
          bestScore = value;
          best = candidate;
        }
      }
    }
  }

  if (best === settings || blockedEarly(hole, lie, best, wind, skill)) return settings;
  // Less accurate players still clip the near obstacle more often.
  const slip = clamp((100 - skill.accuracy) / 100 * 0.7, 0.04, 0.42);
  return rand() < slip ? settings : best;
}
