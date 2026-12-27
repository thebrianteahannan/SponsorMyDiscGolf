import { FT, type Hole } from "./holes";
import { DISCS, simulateThrow, type Stability, type ThrowSettings, type ThrowStyle } from "./physics";
import { limitThrow } from "./skillThrows";
import type { PlayerSkill } from "./skills";

const openHole: Hole = {
  id: "distance-estimate", name: "Distance estimate", par: 5,
  path: [{ x: 0, z: 0 }, { x: 0, z: 400 }],
  fairwayWidth: 100, trees: [], water: [],
};
const start = { x: 0, z: 0 };
const wind = { x: 0, z: 0 };
const cache = new Map<string, Record<string, number>>();

export function discDistances(skill: PlayerSkill, stability: Stability, style: ThrowStyle): Record<string, number> {
  const key = `${skill.maxDrive}|${stability}|${style}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const base: ThrowSettings = {
    discId: "driver", stability: "stock", aim: 0, launch: 8, hyzer: -5,
    nose: 2, velocity: 50, spin: 75, style, throwType: "air",
  };
  // Find the power needed for a stock driver to reach this player's maximum drive.
  let low = 20, high = 75;
  for (let i = 0; i < 8; i++) {
    const mid = (low + high) / 2;
    const sim = simulateThrow(openHole, start, { ...base, velocity: mid }, wind);
    if (sim.carried / FT < skill.maxDrive) low = mid;
    else high = mid;
  }
  const velocity = (low + high) / 2;
  const result: Record<string, number> = {};
  for (const disc of DISCS) {
    const { sim } = limitThrow(openHole, start, { ...base, discId: disc.id, stability, velocity }, wind, skill);
    result[disc.id] = Math.min(skill.maxDrive, Math.round(sim.carried / FT / 5) * 5);
  }
  cache.set(key, result);
  return result;
}
