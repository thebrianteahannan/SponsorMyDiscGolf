import { basketOf, distance, type Hole, type Point } from "./holes";
import { DISCS, solvePutt, type ThrowSettings, type Wind } from "./physics";
import { limitThrow } from "./skillThrows";
import type { PlayerSkill } from "./skills";

export function resetThrowSettings(
  hole: Hole, lie: Point, current: ThrowSettings, wind: Wind, skill: PlayerSkill, aim: number,
): ThrowSettings {
  const base: ThrowSettings = {
    ...current,
    stability: "stock",
    aim,
    launch: 8,
    hyzer: -5,
    nose: 2,
    velocity: 75 * 0.75,
    spin: 75,
    linedUp: false,
    needsDisc: true,
    sandbag: false,
    dirt: false,
    puttType: undefined,
    puttingStance: "stagger",
    throwType: undefined,
    skillResult: undefined,
    flightScale: undefined,
    straddle: undefined,
  };
  const remaining = distance(lie, basketOf(hole));
  // Short putts keep their existing automatic putting setup.
  if (remaining <= 10) return solvePutt(hole, lie, { ...base, style: "backhand" }, wind);

  // Compare each disc's normal flight without obstacles or assisted upshots.
  const openHole: Hole = {
    id: "auto-disc", name: "Auto disc", par: 5,
    path: [{ x: 0, z: 0 }, { x: 0, z: 400 }],
    fairwayWidth: 100, trees: [], water: [],
  };
  const a = aim * Math.PI / 180;
  const relativeWind = {
    x: wind.x * Math.cos(a) - wind.z * Math.sin(a),
    z: wind.x * Math.sin(a) + wind.z * Math.cos(a),
  };
  let discId = DISCS[0].id;
  let best = Infinity;
  for (const disc of DISCS) {
    const { sim } = limitThrow(openHole, { x: 0, z: 0 }, { ...base, discId: disc.id, aim: 0 }, relativeWind, skill);
    const score = Math.abs(sim.carried - remaining);
    if (score < best) {
      best = score;
      discId = disc.id;
    }
  }
  return { ...base, discId };
}
