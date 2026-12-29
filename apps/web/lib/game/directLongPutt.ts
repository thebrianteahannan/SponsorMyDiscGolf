import { clamp, distance, headingTo, basketOf, type Hole, type Point } from "./holes";
import type { ThrowSettings } from "./physics";
import { shortGameSettings } from "./shortGame";

export function directLongPutt(hole: Hole, lie: Point, settings: ThrowSettings, type: "long" | "jump" | "step"): ThrowSettings {
  const d = distance(lie, basketOf(hole));
  return {
    ...shortGameSettings(hole, lie, settings, type),
    discId: "putter",
    stability: "stock",
    needsDisc: false,
    linedUp: true,
    aim: headingTo(lie, basketOf(hole)) * 180 / Math.PI,
    velocity: clamp(12 + d * 0.65, 15, 50),
    straddle: undefined,
    flightScale: undefined,
    skillResult: undefined,
  };
}
