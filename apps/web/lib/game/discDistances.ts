import { FT, type Hole } from "./holes";
import { DISCS, type Stability, type ThrowSettings, type ThrowStyle } from "./physics";
import { limitThrow } from "./skillThrows";
import { discMaxDistance, type PlayerSkill } from "./skills";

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
    discId: "driver", stability, aim: 0, launch: 8, hyzer: -5,
    nose: 2, velocity: 75, spin: 75, style, throwType: "air",
  };
  const result: Record<string, number> = {};
  for (const disc of DISCS) {
    const { sim } = limitThrow(openHole, start, { ...base, discId: disc.id }, wind, skill);
    result[disc.id] = Math.round(Math.min(discMaxDistance(skill, disc.id), sim.carried / FT) / 5) * 5;
  }
  cache.set(key, result);
  return result;
}
