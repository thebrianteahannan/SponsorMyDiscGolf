import {
  FT, basketOf, clamp, distance, headingTo, inWater, pathDistance, segmentDistance,
  type Hole, type Point,
} from "./holes";
import { DISCS, solvePutt, type Simulation, type ThrowSettings, type Wind } from "./physics";
import { limitThrow } from "./skillThrows";
import { discMaxDistance, type PlayerSkill } from "./skills";
import { isPutting } from "./puttingFlight";
import { intentionalRoller } from "./rollers";
import { getLowBranches } from "./lowBranches";
import { gateTarget, nextGate } from "./mandos";

const DEG = 180 / Math.PI;

function normalize(angle: number) {
  return ((angle + 180) % 360 + 360) % 360 - 180;
}

/** Suggest an approximate, controlled line using the player's chosen disc and throw. */
export function recommendLine(
  hole: Hole, lie: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill,
  rand: () => number = Math.random,
): ThrowSettings {
  const basket = basketOf(hole);
  const remaining = distance(lie, basket);
  const disc = DISCS.find((d) => d.id === settings.discId) ?? DISCS[0];
  const roller = intentionalRoller(settings);
  const putting = isPutting(remaining, settings, disc.type);
  const base: ThrowSettings = { ...settings, flightScale: undefined, skillResult: undefined };

  let best = base;
  let bestScore = Infinity;

  function score(candidate: ThrowSettings, sim: Simulation) {
    if (sim.outcome === "water" || sim.outcome === "ob") return 1000 + distance(sim.next, basket) * 0.1;
    const end = sim.outcome === "holed" ? basket : sim.next;
    const toBasket = distance(end, basket);
    const center = pathDistance(end, hole.path);
    // Near the basket, being close to the basket matters more than the fairway center.
    const centerWeight = clamp((toBasket - 8) / 20, 0, 1);
    let value = toBasket + center * (0.15 + 0.85 * centerWeight);
    if (center > hole.fairwayWidth / 2) value += (center - hole.fairwayWidth / 2) * 1.5;
    value += sim.treeHits * 25;
    value += Math.max(0, candidate.velocity - 56.25) * 0.8;
    if (hole.water.some((w) => inWater(end, w, 6))) value += 15;

    let drift = 0;
    let samples = 0;
    const step = Math.max(1, Math.floor(sim.frames.length / 8));
    for (let i = step; i < sim.frames.length; i += step) {
      drift += pathDistance(sim.frames[i], hole.path);
      samples++;
    }
    if (samples) value += drift / samples * 0.2;
    return value;
  }

  function consider(candidate: ThrowSettings) {
    const sim = limitThrow(hole, lie, candidate, wind, skill).sim;
    const value = score(candidate, sim);
    if (value < bestScore) {
      bestScore = value;
      best = candidate;
    }
  }

  // Find the forward part of the hole so doglegs are followed through the fairway.
  let nearest = Infinity;
  let segment = 0;
  for (let i = 0; i < hole.path.length - 1; i++) {
    const d = segmentDistance(lie, hole.path[i], hole.path[i + 1]);
    if (d < nearest) {
      nearest = d;
      segment = i;
    }
  }
  const forward: Point[] = [];
  for (let i = segment; i < hole.path.length - 1; i++) {
    const a = hole.path[i], b = hole.path[i + 1];
    const len = distance(a, b);
    const steps = Math.max(1, Math.ceil(len / 10));
    for (let j = 0; j <= steps; j++) {
      const p = { x: a.x + (b.x - a.x) * j / steps, z: a.z + (b.z - a.z) * j / steps };
      if (distance(lie, p) > 5 && distance(p, basket) < remaining) forward.push(p);
    }
  }

  const reach = discMaxDistance(skill, disc.id) * FT;
  const basketHeading = headingTo(lie, basket) * DEG;
  const headings: number[] = [basketHeading];
  if (forward.length && remaining > 30) {
    const desired = Math.min(remaining, reach * 0.9);
    const target = forward.reduce((a, b) =>
      Math.abs(distance(lie, b) - desired) < Math.abs(distance(lie, a) - desired) ? b : a);
    const h = headingTo(lie, target) * DEG;
    if (Math.abs(normalize(h - basketHeading)) > 5) headings.push(h);
    for (let i = segment + 1; i < hole.path.length - 1; i++) {
      const p = hole.path[i];
      if (distance(lie, p) < 5) continue;
      const corner = headingTo(lie, p) * DEG;
      if (headings.length < 3 && headings.every((existing) => Math.abs(normalize(existing - corner)) > 8)) {
        headings.push(corner);
      }
    }
  }

  const gate = nextGate(hole, lie);
  if (gate) headings.push(headingTo(lie, gateTarget(gate)) * DEG);

  if (putting) {
    const solved = solvePutt(hole, lie, base, wind);
    consider({ ...solved, discId: settings.discId, stability: settings.stability, style: settings.style });
    consider(base);
    consider({
      ...base,
      aim: basketHeading,
      launch: remaining < 8 ? 0 : remaining <= 10 ? 3 : settings.launch,
      hyzer: 0,
      nose: 2,
      velocity: remaining <= 10 ? solved.velocity : clamp(12 + remaining * 0.65, 15, 50),
    });
  } else {
    const low = Boolean(hole.canopy) || Boolean(getLowBranches(hole, lie, settings));
    let shapes: Array<Pick<ThrowSettings, "launch" | "hyzer" | "nose">>;
    if (roller) {
      shapes = [{ launch: -8, hyzer: 40, nose: 0 }, { launch: -4, hyzer: 35, nose: 0 }];
    } else if (settings.throwType === "skip") {
      shapes = [{ launch: 2, hyzer: -10, nose: 0 }, { launch: 0, hyzer: -5, nose: 0 }];
    } else if (low) {
      shapes = [{ launch: 0, hyzer: -3, nose: 0 }, { launch: 4, hyzer: -5, nose: 1 }];
    } else {
      shapes = [{ launch: 8, hyzer: -5, nose: 2 }, { launch: 8, hyzer: 0, nose: 2 }];
    }

    let velocities: number[];
    if (remaining <= 20) velocities = [8, 12, 16, 20, 25, 30, 36];
    else if (remaining <= 60) velocities = [15, 20, 25, 30, 35, 40, 45, 50, 56.25];
    else velocities = [25, 32, 38, 44, 50, 56.25, 64];
    if (roller) velocities = velocities.filter((v) => v >= 15);
    if (remaining > 10 && remaining <= 60) {
      const reference = clamp(12 + remaining * 0.65, 15, 50);
      if (!velocities.includes(reference)) velocities.push(reference);
    }

    const offsets = [-16, -8, 0, 8, 16];
    for (const heading of headings) {
      for (const shape of shapes) {
        for (const offset of offsets) {
          for (const velocity of velocities) {
            consider({ ...base, ...shape, aim: normalize(heading + offset), velocity });
          }
        }
      }
    }

    // One modest refinement keeps the recommendation approximate and responsive.
    const coarse: ThrowSettings = best;
    for (const offset of [-4, 0, 4]) {
      for (const dv of [-3, 0, 3]) {
        if (!offset && !dv) continue;
        consider({
          ...coarse,
          aim: normalize(coarse.aim + offset),
          velocity: clamp(coarse.velocity + dv, roller ? 15 : 3, 64),
        });
      }
    }
  }

  // Leave a small amount of error so the recommendation remains a starting point.
  const side = rand() < 0.5 ? -1 : 1;
  const angle = putting ? 0.5 : remaining <= 30 ? 1 : 1.5 + rand() * 1.5;
  const varied: ThrowSettings = {
    ...best,
    aim: normalize(best.aim + side * angle),
    velocity: putting ? best.velocity : clamp(best.velocity * (1 - rand() * 0.03), roller ? 15 : 3, 64),
  };
  const variedSim = limitThrow(hole, lie, varied, wind, skill).sim;
  const variedScore = score(varied, variedSim);
  const chosen = variedScore <= bestScore + Math.max(2, Math.min(remaining, reach) * 0.06) ? varied : best;
  return { ...chosen, discId: settings.discId, stability: settings.stability, style: settings.style };
}
