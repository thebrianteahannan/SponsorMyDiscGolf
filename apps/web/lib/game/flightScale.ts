import { FT, basketOf, clamp, distance, type Hole, type Point } from "./holes";
import { DISCS, simulateThrow, type ThrowSettings } from "./physics";
import { isPutting } from "./puttingFlight";
import { intentionalRoller } from "./rollers";
import { planUpshot } from "./upshots";
import { discMaxDistance, type PlayerSkill } from "./skills";
import { getStraddle } from "./straddle";

const openHole: Hole = {
  id: "distance-estimate", name: "Distance estimate", par: 5,
  path: [{ x: 0, z: 0 }, { x: 0, z: 400 }],
  fairwayWidth: 100, trees: [], water: [],
};
const baselines = new Map<string, number>();

export function scaledThrow(hole: Hole, start: Point, settings: ThrowSettings, skill: PlayerSkill): ThrowSettings {
  const scaled = normalScaledThrow(hole, start, settings, skill);
  if (!getStraddle(hole, start, settings)) return scaled;
  // A straddle stance prevents a full run-up.
  if (scaled.flightScale !== undefined) return { ...scaled, flightScale: scaled.flightScale * 0.8 };
  if (intentionalRoller(scaled)) return { ...scaled, velocity: Math.max(Math.min(15, scaled.velocity), scaled.velocity * 0.85) };
  return scaled;
}

function normalScaledThrow(hole: Hole, start: Point, settings: ThrowSettings, skill: PlayerSkill): ThrowSettings {
  const disc = DISCS.find((d) => d.id === settings.discId) ?? DISCS[0];
  if (
    intentionalRoller(settings) ||
    isPutting(distance(start, basketOf(hole)), settings, disc.type) ||
    planUpshot(hole, start, settings, { x: 0, z: 0 }, disc.type)
  ) {
    if (settings.flightScale === undefined) return settings;
    const rest = { ...settings };
    delete rest.flightScale;
    return rest;
  }

  const key = `${skill.maxDrive}|${disc.id}|${settings.style}|${settings.stability}`;
  let full = baselines.get(key);
  if (full === undefined) {
    const reference: ThrowSettings = {
      discId: disc.id, stability: settings.stability, aim: 0, launch: 8, hyzer: -5,
      nose: 2, velocity: 50, spin: 75, style: settings.style, throwType: "air",
    };
    const origin = { x: 0, z: 0 };
    const baseline = simulateThrow(openHole, origin, reference, { x: 0, z: 0 }).carried / FT;
    const stabilityFactor = settings.stability === "overstable" ? 0.96 : 1;
    const target = discMaxDistance(skill, disc.id) * stabilityFactor;
    full = target / Math.max(1, baseline);
    for (let i = 0; i < 3; i++) {
      const actual = simulateThrow(openHole, origin, { ...reference, flightScale: full }, { x: 0, z: 0 }).carried / FT;
      if (actual <= 0 || Math.abs(actual - target) < 0.5) break;
      full *= target / actual;
    }
    baselines.set(key, full);
  }
  // Preserve gentle throws and spread stronger throws across the power range.
  const velocity = settings.velocity;
  let effective = velocity;
  if (velocity > 30 && velocity <= 56.25) {
    effective = 30 + (velocity - 30) * (17 / 26.25);
  } else if (velocity > 56.25) {
    effective = 47 + (Math.min(velocity, 75) - 56.25) * (3 / 18.75);
  }
  const t = clamp((effective - 20) / 30, 0, 1);
  const blend = t * t * (3 - 2 * t);
  return {
    ...settings,
    velocity: effective,
    flightScale: 1 + (full - 1) * blend,
  };
}

export function powerPercent(velocity: number) {
  return Math.round(clamp(velocity / 75, 0, 1) * 100);
}

export function powerLoss(velocity: number) {
  const power = clamp(velocity / 75, 0, 1);
  if (power <= 0.75 + 0.000001) return 0;
  return Math.pow((power - 0.75) / 0.25, 1.4);
}
