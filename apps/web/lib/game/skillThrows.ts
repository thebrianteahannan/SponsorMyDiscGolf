import { FT, basketOf, clamp, distance, headingTo, type Hole, type Point } from "./holes";
import { DISCS, simulateThrow, type Simulation, type ThrowSettings, type Wind } from "./physics";
import { isPutting } from "./puttingFlight";
import { intentionalRoller } from "./rollers";
import { planUpshot } from "./upshots";
import { discMaxDistance, type PlayerSkill } from "./skills";
import { powerLoss, scaledThrow } from "./flightScale";
import { getStraddle, lockStraddle } from "./straddle";
import { closePuttMiss } from "./closePuttMiss";
import { terrainHeight } from "./terrain";
import { gripAccuracy, gripFactor } from "./sandbag";
import { basketLift } from "./raisedBasket";

const RAD = Math.PI / 180;

export type SkillThrow = {
  settings: ThrowSettings;
  sim: Simulation;
  limited: boolean;
};

function reach(sim: Simulation, start: Point) {
  let max = 0;
  for (const frame of sim.frames) {
    const dx = frame.x - start.x;
    const dz = frame.z - start.z;
    max = Math.max(max, dx * dx + dz * dz);
  }
  return Math.sqrt(max);
}

export function limitThrow(
  hole: Hole, start: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill,
  initial?: Simulation,
): SkillThrow {
  const scaled = scaledThrow(hole, start, settings, skill);
  const sim = initial && scaled.flightScale === undefined ? initial : simulateThrow(hole, start, scaled, wind);
  const limit = (scaled.flightScale !== undefined ? discMaxDistance(skill, scaled.discId) : skill.maxDrive) * FT;
  settings = scaled;
  if (reach(sim, start) <= limit + 0.05) return { settings, sim, limited: false };

  if (scaled.flightScale !== undefined) {
    let factor = limit / reach(sim, start);
    for (let i = 0; i < 4; i++) {
      const candidate = { ...scaled, flightScale: scaled.flightScale * factor };
      const result = simulateThrow(hole, start, candidate, wind);
      const r = reach(result, start);
      if (r <= limit + 0.05) return { settings: candidate, sim: result, limited: true };
      factor *= limit / r;
    }
  }

  const roller = intentionalRoller(settings);
  let low = roller ? 15 : Math.min(3, settings.velocity);
  let high = settings.velocity;
  let best: SkillThrow | null = null;
  let bestReach = -1;
  const consider = (velocity: number) => {
    const candidate = { ...settings, velocity };
    const result = simulateThrow(hole, start, candidate, wind);
    const r = reach(result, start);
    if (r <= limit + 0.001) {
      if (r > bestReach) {
        best = { settings: candidate, sim: result, limited: true };
        bestReach = r;
      }
      return true;
    }
    return false;
  };

  for (let i = 0; i < 7; i++) {
    const mid = (low + high) / 2;
    if (consider(mid)) low = mid;
    else high = mid;
  }
  if (best) return best;
  if (consider(low) && best) return best;

  // Last resort: stop the disc at the player's maximum distance.
  const index = sim.frames.findIndex((frame) => distance(start, frame) > limit);
  const frames = sim.frames.slice(0, Math.max(1, index));
  const last = frames[frames.length - 1];
  frames.push({ ...last, y: terrainHeight(hole, last) + 0.04, bank: 0 });
  const rest = { x: last.x, z: last.z };
  return {
    settings,
    limited: true,
    sim: {
      ...sim, frames, outcome: "landed", rest, next: rest, carried: distance(start, rest),
      message: `Landed ${Math.round(distance(rest, basketOf(hole)) / FT)} ft from the basket.`,
    },
  };
}

export function throwDifficulty(hole: Hole, start: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill) {
  const disc = DISCS.find((d) => d.id === settings.discId) ?? DISCS[0];
  let difficulty = 1;
  difficulty += Math.max(0, Math.abs(settings.hyzer) - 15) / 60;
  difficulty += Math.max(0, Math.abs(settings.launch - 8) - 12) / 60;
  difficulty += Math.max(0, Math.abs(settings.nose - 2) - 5) / 20;
  difficulty += Math.max(0, 45 - settings.spin) / 100;
  difficulty += Math.hypot(wind.x, wind.z) / 25;
  if (settings.style === "forehand") difficulty += 0.1;
  if (disc.type === "Driver" && skill.rating < 950) difficulty += (950 - skill.rating) / 600;
  if (settings.velocity > 60) difficulty += (settings.velocity - 60) / 60;
  if (intentionalRoller(settings)) difficulty += 0.15;
  if (settings.puttType === "jump") difficulty += distance(start, basketOf(hole)) <= 20 ? 0.15 : 0;
  if (settings.puttType === "step") difficulty += 0.05;
  return difficulty * gripFactor(hole, settings);
}

export function mistakeChance(hole: Hole, start: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill) {
  return clamp((100 - skill.consistency) / 100 * 0.45 * throwDifficulty(hole, start, settings, wind, skill), 0.01, 0.75);
}

export function puttingChance(
  hole: Hole, start: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill, error: number,
) {
  const d = distance(start, basketOf(hole));
  const feet = d / FT;
  const closePutt = d <= 22 * FT + 0.02;
  const disc = DISCS.find((item) => item.id === settings.discId) ?? DISCS[0];
  const c1 = skill.c1 / 100;
  const c2 = skill.c2 / 100;
  // Listed C1 is the rate near the edge of the circle. Closer putts rise toward a rating-based peak.
  const peak = clamp(0.68 + c1 * 0.37, c1, 0.997);
  let chance: number;
  if (feet <= 11) chance = 0.998;
  else if (closePutt) chance = peak;
  else if (d <= 10) chance = peak + (c1 - peak) * ((feet - 22) / 11);
  else if (d <= 20) {
    const near = clamp(c1 * 0.42 + c2 * 0.35, c2, 0.72);
    chance = near + (c2 - near) * ((d - 10) / 10);
  } else chance = c2 * clamp(1 - (d - 20) / 45, 0.15, 1);
  if (disc.type !== "Putter" && disc.type !== "Approach") chance *= 0.6;
  if (Math.abs(error) > 8 * RAD) chance *= 0.6;
  const windPenalty = Math.hypot(wind.x, wind.z) / 25 * (100 - skill.accuracy) / 100;
  const anglePenalty = Math.max(0, Math.abs(settings.hyzer) - 15) / 100
    + Math.max(0, Math.abs(settings.nose - 2) - 6) / 100;
  chance -= windPenalty * 0.5 + anglePenalty;
  if (settings.puttType === "jump" && d <= 20) chance -= 0.05 * (100 - skill.consistency) / 40;
  if (settings.puttType === "step" && d <= 10) chance -= 0.03;
  if (settings.puttType === "jump" && d > 20) chance += 0.03;
  const grip = gripAccuracy(hole, settings);
  // Close putts stay reliable even when hands are hot or wet.
  chance *= closePutt ? Math.max(grip, 0.99) : grip;
  chance *= 1 - basketLift(hole) / FT * (closePutt ? 0.003 : 0.015);
  return clamp(chance, 0.01, closePutt ? 0.997 : 0.99);
}

export function executeSkillThrow(
  hole: Hole, start: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill,
  preview?: SkillThrow, rand: () => number = Math.random,
): SkillThrow {
  settings = lockStraddle(hole, start, settings);
  const straddling = getStraddle(hole, start, settings) !== null;
  const intended = preview ?? limitThrow(hole, start, settings, wind, skill);
  const basket = basketOf(hole);
  const d = distance(start, basket);
  const disc = DISCS.find((item) => item.id === settings.discId) ?? DISCS[0];
  const heading = headingTo(start, basket);
  const aim = settings.aim * RAD;
  const error = Math.atan2(Math.sin(aim - heading), Math.cos(aim - heading));
  const roller = intentionalRoller(settings);
  const putting = !roller && isPutting(d, settings, disc.type);
  const upshot = !roller && planUpshot(hole, start, settings, wind, disc.type) !== null;
  const side = rand() < 0.5 ? -1 : 1;
  const inaccuracy = (100 - skill.accuracy) / 100;

  const reasonablePutt = putting && Math.abs(error) <= 15 * RAD &&
    Math.abs(settings.hyzer) <= 30 && settings.launch >= -10 && settings.launch <= 30 &&
    (d > 10 || (
      settings.velocity >= Math.max(3, d / FT * 0.45) && settings.velocity <= 50
    ));

  if (reasonablePutt || (!putting && upshot)) {
    let chance: number;
    if (putting) {
      chance = puttingChance(hole, start, settings, wind, skill, error);
      if (!reasonablePutt) chance = 0;
    } else {
      chance = (0.03 + skill.accuracy / 100 * 0.07) * (d <= 20 ? 1.5 : 1);
      if (Math.abs(error) > 15 * RAD) chance *= 0.5;
      chance /= throwDifficulty(hole, start, settings, wind, skill);
    }
    const loss = powerLoss(settings.velocity);
    chance *= 1 - 0.75 * loss;
      if (straddling) chance *= 0.8;
    if (!putting) chance *= 1 - basketLift(hole) / FT * 0.015;
    const make = rand() < chance;
    const mistake = !make && rand() < mistakeChance(hole, start, settings, wind, skill);
    const spread = 2.7 + (2 + rand() * 10) * (0.25 + inaccuracy * 1.8) + loss * 15 + (straddling ? 2 : 0);
    const missCap = !putting ? 18 : d <= 10 ? 2.4 + 2.2 * (d / 10) : 4.6 + 6 * ((d - 10) / 10);
    const miss = mistake
      ? Math.min(missCap + 2 + rand() * 3 * (0.6 + inaccuracy), putting && d <= 10 ? 8 : 16)
      : Math.min(spread, missCap);
    const closeMiss = putting && d <= 22 * FT + 0.02;
    const cappedMiss = closeMiss ? Math.min(miss, 4.2) : miss;
    const angle = heading + side * (Math.PI / 2) + (rand() - 0.5) * 1.2;
    const actual: ThrowSettings = { ...settings, skillResult: { make, miss: cappedMiss, angle } };
    const result = limitThrow(hole, start, actual, wind, skill);
    if (putting && make && result.sim.outcome !== "holed" && intended.sim.outcome === "holed") {
      result.sim = intended.sim;
    }
    if (mistake && result.sim.outcome !== "holed") {
      result.sim = { ...result.sim, misfire: {
        rating: skill.rating,
        chance: (1 - chance) * mistakeChance(hole, start, settings, wind, skill),
        reason: "Your short game went off line.",
      } };
    }
    if (reasonablePutt && !make) {
      const close = closePuttMiss(hole, start, settings, result.sim, intended.sim, side, rand, wind, skill.rating);
      if (close.basketHit) return { ...result, sim: close };
    }
    if (result.sim.outcome !== "holed") {
      const text = putting
        ? `You missed the putt to the ${side < 0 ? "left" : "right"}.`
        : mistake ? "You missed your line." : "";
      if (text) result.sim = { ...result.sim, message: `${text} ${result.sim.message}` };
    }
    return result;
  }

  const difficulty = throwDifficulty(hole, start, settings, wind, skill);
  const loss = powerLoss(settings.velocity);
  const normalMistake = mistakeChance(hole, start, settings, wind, skill);
  const baseMistake = straddling ? Math.min(0.8, normalMistake + 0.1) : normalMistake;
  const mistake = rand() < baseMistake + (1 - baseMistake) * 0.55 * loss;
  const actual = { ...settings };
  let text = "";
  const variation = () => rand() * 2 - 1;

  actual.aim += variation() * 6 * inaccuracy * difficulty;
  if (straddling) actual.aim += variation() * (2 + 3 * inaccuracy);
  actual.velocity = Math.max(roller ? 15 : 3, settings.velocity * (1 + variation() * 0.08 * inaccuracy));
  if (loss > 0) {
    actual.aim += side * loss * (8 + rand() * 12);
    actual.hyzer = clamp(actual.hyzer + variation() * 15 * loss, -45, 45);
  }

  if (mistake) {
    const kind = rand();
    if (kind < 0.45) {
      actual.aim += side * (4 + 22 * inaccuracy) * (0.7 + rand() * 0.5);
      text = `You missed your line to the ${side < 0 ? "left" : "right"}.`;
    } else if (kind < 0.8) {
      actual.hyzer = clamp(settings.hyzer + side * (6 + 25 * inaccuracy), -45, 45);
      if (roller) actual.hyzer = Math.max(35, actual.hyzer);
      actual.aim += side * (2 + 8 * inaccuracy);
      text = "You released the disc at the wrong angle.";
    } else {
      actual.nose = clamp(settings.nose + 3 + 12 * inaccuracy, -10, 15);
      actual.velocity = Math.max(roller ? 15 : 3, actual.velocity * (1 - (0.05 + 0.2 * inaccuracy)));
      text = "You released the disc nose up and lost power.";
    }
  }

  // Start from the velocity the player is capable of, so capped power still varies naturally.
  if (intended.limited && intended.settings.flightScale === undefined) {
    const ratio = settings.velocity > 0 ? actual.velocity / settings.velocity : 1;
    actual.velocity = Math.max(roller ? 15 : 3, intended.settings.velocity * ratio);
  }

  const result = limitThrow(hole, start, actual, wind, skill);
  if (text && result.sim.outcome !== "holed") {
    result.sim = {
      ...result.sim,
      message: `${text} ${result.sim.message}`,
      misfire: { rating: skill.rating, chance: baseMistake + (1 - baseMistake) * 0.55 * loss, reason: text },
    };
  }
  return result;
}
