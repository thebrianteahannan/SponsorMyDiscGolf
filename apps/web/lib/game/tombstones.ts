import { clamp, hashString, inWater, pathDistance, type Hole, type Point } from "./holes";
import type { ThrowSettings } from "./physics";

const RAD = Math.PI / 180;

export function isTombstone(
  hole: Hole, point: Point, bank: number, maxHeight: number,
  settings: ThrowSettings, assisted: boolean,
) {
  if (assisted || settings.throwType === "roller" || settings.throwType === "skip" || settings.hyzer > -10 || maxHeight < 4) return false;
  const hand = settings.style === "backhand" ? 1 : -1;
  const steepness = -bank * hand / RAD;
  if (steepness < 55) return false;

  const rough = pathDistance(point, hole.path) > hole.fairwayWidth / 2;
  const nearWater = hole.water.some((w) => inWater(point, w, 4));
  let chance = 0.15 + clamp((steepness - 55) / 22, 0, 1) * 0.1 + clamp((maxHeight - 4) / 12, 0, 1) * 0.1;
  if (settings.stability === "overstable") chance += 0.25;
  if (settings.stability === "understable") chance -= 0.1;
  if (rough) chance += 0.1;
  if (nearWater) chance += 0.1;
  chance = clamp(chance, 0.05, 0.8);

  // Stable for the same throw so previews and replays show the same landing.
  const seed = [
    point.x.toFixed(2), point.z.toFixed(2), settings.discId, settings.stability,
    settings.aim.toFixed(1), settings.launch, settings.hyzer, settings.velocity,
  ].join(":");
  return hashString(seed) / 4294967296 < chance;
}
