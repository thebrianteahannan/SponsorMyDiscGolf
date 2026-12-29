import {
  FT, basketOf, distance, headingTo, pathDistance, segmentDistance,
  type Hole, type Point,
} from "./holes";
import {
  DISCS, describeWind, flightFor, flightLabel,
  type Disc, type Simulation, type Stability, type ThrowSettings, type Wind,
} from "./physics";
import { limitThrow } from "./skillThrows";
import { discMaxDistance, type PlayerSkill } from "./skills";
import { formatDistance } from "./units";

export type DiscRecommendation = {
  discId: string;
  stability: Stability;
  reason: () => string;
};

export function recommendDisc(
  hole: Hole, lie: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill,
): DiscRecommendation {
  const basket = basketOf(hole);
  const remaining = distance(lie, basket);
  const basketAim = headingTo(lie, basket) * 180 / Math.PI;
  const conditions = describeWind(wind, basketAim);
  const headwind = conditions.forward / 0.44704 <= -4;
  const tailwind = conditions.forward / 0.44704 >= 4;
  const stability: Stability = remaining <= 20 ? "stock" : headwind ? "overstable" : "stock";

  function windReason() {
    if (conditions.speed === 0) return "The air is calm, so a stock flight should follow a predictable path.";
    if (remaining <= 10) return "";
    if (headwind && stability === "overstable") {
      return `There is a ${conditions.speed} mph headwind, and the overstable flight helps the disc resist turning over.`;
    }
    if (tailwind) {
      return `The ${conditions.speed} mph tailwind will carry the disc farther, so you can throw with less power.`;
    }
    return `The recommended disc was compared with your other discs in the current ${conditions.speed} mph wind (${conditions.label.toLowerCase()}).`;
  }

  function result(disc: Disc, main: () => string, extra: () => string = () => ""): DiscRecommendation {
    return {
      discId: disc.id,
      stability,
      reason: () => [main(), extra(), windReason()].filter(Boolean).join(" "),
    };
  }

  if (remaining <= 20) {
    const disc = DISCS[0];
    return result(disc, () => remaining <= 10
      ? `You're ${formatDistance(remaining)} from the basket. A putter gives you the most control for a short putt and the best chance of making it.`
      : `You're ${formatDistance(remaining)} from the basket. A putter is slow and easy to control, making it a good choice for a long putt or a short approach.`);
  }

  const aims = [basketAim];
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
    const diff = Math.abs(((aim - basketAim + 540) % 360) - 180);
    if (diff > 5) aims.push(aim);
    break;
  }

  const candidates = remaining <= 60
    ? DISCS.filter((d) => d.type === "Putter" || d.type === "Approach" || d.type === "Midrange")
    : DISCS;
  const velocities = remaining <= 60 ? [25, 35, 45, 56.25] : [35, 45, 56.25, 64];

  let best: { disc: Disc; settings: ThrowSettings; sim: Simulation; score: number } | undefined;
  for (const disc of candidates) {
    for (const heading of aims) {
      for (const offset of [-8, 0, 8]) {
        for (const velocity of velocities) {
          const candidate: ThrowSettings = {
            ...settings,
            discId: disc.id,
            stability,
            needsDisc: false,
            throwType: settings.throwType ?? "air",
            puttType: undefined,
            flightScale: undefined,
            skillResult: undefined,
            aim: heading + offset,
            launch: settings.throwType ? settings.launch : hole.canopy ? 2 : 8,
            hyzer: settings.throwType ? settings.hyzer : -5,
            nose: settings.throwType ? settings.nose : 2,
            velocity,
            spin: 75,
          };
          const sim = limitThrow(hole, lie, candidate, wind, skill).sim;
          const end = sim.outcome === "holed" ? basket : sim.next;
          let score = distance(end, basket) + sim.treeHits * 30;
          if (sim.outcome === "water" || sim.outcome === "ob") score += 1000;
          const center = pathDistance(end, hole.path);
          if (center > hole.fairwayWidth / 2) score += (center - hole.fairwayWidth / 2) * 1.5;
          // Prefer a slower, easier disc when two discs finish in similar places.
          score += disc.flight.speed * 0.9;
          score += Math.max(0, velocity - 56.25) * 0.8;
          if (disc.type === "Driver" && skill.rating < 900) score += 3;
          if (!best || score < best.score) best = { disc, settings: candidate, sim, score };
        }
      }
    }
  }

  const chosen = best!;
  const { disc, sim } = chosen;
  const reach = discMaxDistance(skill, disc.id);
  return result(
    disc,
    () => {
      const from = `You're ${formatDistance(remaining)} from the basket.`;
      if (remaining > reach * FT) {
        return `${from} This ${disc.type.toLowerCase()} gives you the distance to get as close as you can at your skill level, with a maximum of about ${formatDistance(reach * FT)}.`;
      }
      if (disc.type === "Driver" || disc.type === "Fairway") {
        return `${from} This ${disc.type.toLowerCase()} has enough distance to reach toward the basket at your skill level, with a maximum of about ${formatDistance(reach * FT)}.`;
      }
      return `${from} This ${disc.type.toLowerCase()} can cover that distance while giving you more control than a faster driver.`;
    },
    () => {
      if (sim.outcome === "water" || sim.outcome === "ob") {
        return "This is a difficult lie; use a careful line and watch for hazards.";
      }
      const end = sim.outcome === "holed" ? basket : sim.next;
      const power = Math.round(chosen.settings.velocity / 75 * 100);
      const finish = sim.outcome === "holed"
        ? "A simulated throw with it reaches the basket."
        : `A simulated throw at ${power}% power finishes about ${formatDistance(distance(end, basket))} from the basket${sim.treeHits === 0 ? " without hitting a tree" : ""}.`;
      return finish;
    },
  );
}

export function recommendationTitle(recommendation: DiscRecommendation) {
  const disc = DISCS.find((d) => d.id === recommendation.discId) ?? DISCS[0];
  return `${disc.type} · ${recommendation.stability} · ${flightLabel(flightFor(disc, recommendation.stability))}`;
}
