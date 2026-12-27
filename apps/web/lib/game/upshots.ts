import {
  BASKET_SCALE, FT, basketOf, clamp, distance, headingTo, inWater, segmentDistance, teeOf,
  type Hole, type Point,
} from "./holes";
import type { DiscType, ThrowSettings, Wind } from "./physics";

const RAD = Math.PI / 180;
export const UPSHOT_RANGE = 60;

export type UpshotPlan = {
  target: Point;
  endHeight: number;
  duration: number;
  arc: number;
  make: boolean;
};

export function canChoosePutt(remaining: number) {
  return remaining > 10 && remaining <= UPSHOT_RANGE;
}

function randomValues(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function planUpshot(hole: Hole, start: Point, settings: ThrowSettings, wind: Wind, discType: DiscType): UpshotPlan | null {
  if (settings.throwType === "roller" || settings.throwType === "skip") return null;
  const basket = basketOf(hole);
  const d = distance(start, basket);
  const forced = settings.skillResult;
  if (!forced && !canChoosePutt(d)) return null;
  const putting = settings.puttType === "long" || settings.puttType === "jump" || settings.puttType === "step";
  if (!forced && !putting && settings.puttType !== "short" && distance(start, teeOf(hole)) < 0.1) return null;

  const heading = headingTo(start, basket);
  const aim = settings.aim * RAD;
  const error = Math.atan2(Math.sin(aim - heading), Math.cos(aim - heading));
  if (!forced && Math.abs(error) > 30 * RAD) return null;

  const rand = randomValues([
    start.x.toFixed(3), start.z.toFixed(3), wind.x.toFixed(3), wind.z.toFixed(3),
    settings.discId, settings.puttType ?? "",
  ].join(":"));
  const makeRoll = rand();
  const closeRoll = rand();
  const spread = rand();
  const angle = rand() * Math.PI * 2;

  const suitable = discType === "Putter" || discType === "Approach";
  let makeChance = 0.08;
  if (putting) {
    makeChance = d <= 20
      ? 0.5 - 0.15 * ((d - 10) / 10)
      : Math.max(0.12, 0.35 - 0.23 * ((d - 20) / 30));
    if (!suitable) makeChance *= 0.6;
  }
  if (Math.abs(error) > 15 * RAD) makeChance *= 0.5;
  const make = forced ? forced.make : makeRoll < makeChance;

  // Most upshots finish within 5 ft; nearly all of the rest finish within 15–20 ft.
  const poorAim = Math.abs(error) > 15 * RAD;
  const closeChance = poorAim ? 0.5 : 0.75;
  let missFeet: number;
  if (closeRoll < closeChance) missFeet = 2.7 + spread * 2.1;
  else missFeet = 5.5 + spread * 12.5;
  if (forced) missFeet = forced.miss;

  let target: Point = { ...basket };
  if (!make) {
    for (let i = 0; i < 12; i++) {
      const a = (forced ? forced.angle : angle) + i * Math.PI / 6;
      const candidate = {
        x: basket.x + Math.sin(a) * missFeet * FT,
        z: basket.z + Math.cos(a) * missFeet * FT,
      };
      const blocked = segmentDistance(basket, start, candidate) < 0.5 * BASKET_SCALE ||
        hole.water.some((w) => inWater(candidate, w, 0.2)) ||
        hole.trees.some((tree) => distance(candidate, tree) < 0.4 * tree.scale);
      target = candidate;
      if (!blocked) break;
    }
  }

  return {
    target,
    endHeight: make ? 0.92 * BASKET_SCALE : 0.04,
    duration: clamp(d / (putting ? 15 : 13), 0.9, 3.6),
    arc: make ? 0.45 + d * 0.025 : d <= 10 ? 0.25 + d * 0.04 : 1.0 + d * 0.045,
    make,
  };
}

export function upshotPoint(start: Point, plan: UpshotPlan, time: number) {
  const u = clamp(time / plan.duration, 0, 1);
  return {
    x: start.x + (plan.target.x - start.x) * u,
    y: 1.5 * (1 - u) + plan.endHeight * u + 4 * plan.arc * u * (1 - u),
    z: start.z + (plan.target.z - start.z) * u,
  };
}
