import {
  BASKET_SCALE, FT, basketOf, clamp, distance, headingTo, inWater, segmentDistance, teeOf,
  type Hole, type Point,
} from "./holes";
import type { DiscType, ThrowSettings, Wind } from "./physics";
import { underBranchHeight } from "./lowBranches";
import { noseTilt, windArc } from "./chainCatch";
import { basketClearance, basketLift, pedestalRadius } from "./raisedBasket";

const RAD = Math.PI / 180;
export const UPSHOT_RANGE = 60;

export type UpshotPlan = {
  target: Point;
  endHeight: number;
  duration: number;
  arc: number;
  make: boolean;
  startHeight?: number;
  under?: { bottom: number; clear: number; height: number };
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
  if (d <= 10 && Math.abs(error) > 15 * RAD) makeChance *= 0.5;
  // Use the same reference speed as the short-game throw choices.
  const referenceVelocity = clamp(12 + d * 0.65, 15, 50);
  const powerRatio = d > 10 ? settings.velocity / referenceVelocity : 1;
  const powerError = Math.abs(powerRatio - 1);
  const powerTolerance = putting ? 0.18 : 0.12;
  const suitablePower = powerError <= powerTolerance;
  const make = (forced ? forced.make : makeRoll < makeChance) && suitablePower;

  // Most upshots finish within 5 ft; nearly all of the rest finish within 15–20 ft.
  const poorAim = Math.abs(error) > 15 * RAD;
  const closeChance = poorAim && (forced || d <= 10) ? 0.5 : 0.75;
  let missFeet: number;
  if (closeRoll < closeChance) missFeet = 2.7 + spread * 2.1;
  else missFeet = 5.5 + spread * 12.5;
  if (forced) missFeet = forced.miss;
  const pedestal = pedestalRadius(hole);
  if (pedestal) missFeet = Math.max(missFeet, basketClearance(hole) / FT);

  let target: Point = { ...basket };
  if (!make) {
    for (let i = 0; i < 12; i++) {
      const a = (forced ? forced.angle : angle) + i * Math.PI / 6;
      const candidate = {
        x: basket.x + Math.sin(a) * missFeet * FT,
        z: basket.z + Math.cos(a) * missFeet * FT,
      };
      const blocked = segmentDistance(basket, start, candidate) < Math.max(0.5 * BASKET_SCALE, pedestal + 0.2) ||
        hole.water.some((w) => inWater(candidate, w, 0.2)) ||
        hole.trees.some((tree) => distance(candidate, tree) < 0.4 * tree.scale);
      target = candidate;
      if (!blocked) break;
    }
  }

  let holed = make;
  if (d > 10) {
    if (!make) {
      // Less power falls short; extra power carries the disc past the basket.
      const shift = Math.max(1 - d, d * (powerRatio - 1));
      target = {
        x: target.x + Math.sin(heading) * shift,
        z: target.z + Math.cos(heading) * shift,
      };
    } else if (!forced && Math.abs(Math.tan(error)) * d > 0.43 * BASKET_SCALE) {
      holed = false;
      const reach = Math.max(1, d * powerRatio);
      target = {
        x: start.x + Math.sin(heading) * reach,
        z: start.z + Math.cos(heading) * reach,
      };
    }

    if (!holed) {
      let rotation = error;
      if (forced && Math.abs(error) > 0.001) {
        const preview = planUpshot(hole, start, { ...settings, skillResult: undefined }, wind, discType);
        // Keep skill-based misses around the basket when the preview is lined up with it.
        if (preview?.make) rotation = 0;
      }
      const dx = target.x - start.x;
      const dz = target.z - start.z;
      target = {
        x: start.x + dx * Math.cos(rotation) + dz * Math.sin(rotation),
        z: start.z + dz * Math.cos(rotation) - dx * Math.sin(rotation),
      };

      // A preview aimed through the basket with suitable power shows the putt going in.
      if (!forced && suitablePower && Math.abs(error) > 0.001) {
        const forward = (target.x - start.x) * Math.sin(heading) + (target.z - start.z) * Math.cos(heading);
        const lateral = (target.x - start.x) * Math.cos(heading) - (target.z - start.z) * Math.sin(heading);
        if (forward > 0 && Math.abs(lateral * d / forward) <= 0.43 * BASKET_SCALE &&
            forward >= d - 0.65 && forward <= d * 1.5) {
          holed = true;
          target = { ...basket };
        }
      }
    }
  }

  const arc = hole.canopy && settings.launch <= 3
    ? Math.min(holed ? 0.45 + d * 0.025 : d <= 10 ? 0.25 + d * 0.04 : 1.0 + d * 0.045, Math.max(0.05, hole.canopy.height - 1.7))
    : holed ? 0.45 + d * 0.025 : d <= 10 ? 0.25 + d * 0.04 : 1.0 + d * 0.045;
  const isPutt = putting || (d <= 10 && settings.puttType !== "short" && suitable);
  const styledArc = isPutt
    ? arc * (settings.puttingStance === "turbo" ? 1.6 : 1) * (settings.puttingRelease === "spin" ? 0.65 : 1) * (1 + noseTilt(settings) * 0.3)
    : arc;
  const lift = basketLift(hole);
  const adjustedArc = Math.max(0.05, styledArc + windArc(wind, heading, d) + (holed ? lift * (isPutt ? 0.08 : 0.35) : 0));
  return {
    target,
    endHeight: holed ? 0.92 * BASKET_SCALE + lift : 0.04,
    duration: clamp(d / (putting ? 15 : 13), 0.9, 3.6) * (isPutt && settings.puttingRelease === "spin" ? 0.85 : 1),
    arc: hole.canopy && settings.launch <= 3
      ? Math.min(adjustedArc, Math.max(0.05, hole.canopy.height - 1.7))
      : adjustedArc,
    make: holed,
  };
}

export function upshotPoint(start: Point, plan: UpshotPlan, time: number) {
  const u = clamp(time / plan.duration, 0, 1);
  const y = (plan.startHeight ?? 1.5) * (1 - u) + plan.endHeight * u + 4 * plan.arc * u * (1 - u);
  return {
    x: start.x + (plan.target.x - start.x) * u,
    y: plan.under ? underBranchHeight(y, distance(start, plan.target) * u, plan.under) : y,
    z: start.z + (plan.target.z - start.z) * u,
  };
}
