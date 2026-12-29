import { FT, basketOf, segmentDistance, type Hole, type Point } from "./holes";
import { treeShape, type ThrowSettings } from "./physics";
import { getStraddle, type Straddle } from "./straddle";
import { canopyAt } from "./terrain";
import { limbBottom } from "./courseDressing";

export function getLowBranches(hole: Hole, lie: Point, settings?: Pick<ThrowSettings, "aim" | "straddle">) {
  if (!settings || hole.trees.length === 0) return null;
  const basket = basketOf(hole);
  if (Math.hypot(basket.x - lie.x, basket.z - lie.z) <= 5 * FT) return null;

  const choice = settings.straddle;
  const aim = (choice && Math.hypot(choice.x - lie.x, choice.z - lie.z) < 0.001 ? choice.aim : undefined) ?? settings.aim;
  const a = aim * Math.PI / 180;
  let bottom = Infinity;
  let clear = 0;
  let straddle: Straddle | null | undefined;

  for (const tree of hole.trees) {
    if ((Math.abs(tree.x - lie.x) > 12 || Math.abs(tree.z - lie.z) > 12) && tree.kind !== "overhanging") continue;
    const shape = treeShape(tree.scale, tree.pine, tree);
    const canopyBottom = shape.canopyY - shape.canopyH;
    if (canopyBottom >= 1.9) continue;
    if (straddle === undefined) straddle = getStraddle(hole, lie, settings);
    const release = straddle?.release ?? lie;
    const end = { x: release.x + Math.sin(a) * 4, z: release.z + Math.cos(a) * 4 };
    if (
      Math.hypot(tree.x - lie.x, tree.z - lie.z) < shape.canopyR + 0.2 ||
      segmentDistance(tree, release, end) < shape.canopyR
    ) {
      bottom = Math.min(bottom, canopyBottom);
      const along = (tree.x - release.x) * Math.sin(a) + (tree.z - release.z) * Math.cos(a);
      clear = Math.max(clear, along + shape.canopyR);
    }
  }
  if (hole.canopy && hole.canopy.height < 1.9 && canopyAt(hole, lie)) {
    bottom = Math.min(bottom, hole.canopy.height);
    clear = Math.max(clear, 4);
  }
  const limb = limbBottom(hole, lie);
  if (limb < 2.15) {
    bottom = Math.min(bottom, limb);
    clear = Math.max(clear, 3);
  }
  if (!Number.isFinite(bottom)) return null;
  return { bottom, clear, height: Math.max(0.3, Math.min(0.7, bottom - 0.4)) };
}

// Keep guided throws low until they have passed beneath the nearby branches.
export function underBranchHeight(y: number, traveled: number, low: { bottom: number; clear: number; height: number }) {
  const blend = Math.max(0, Math.min(1, (traveled - low.clear) / 3));
  const ceiling = Math.max(low.height, low.bottom - 0.12);
  return y <= ceiling ? y : ceiling + (y - ceiling) * blend;
}

export function getLowStance(hole: Hole, lie: Point, settings?: ThrowSettings): Straddle | null {
  const straddle = getStraddle(hole, lie, settings);
  const low = getLowBranches(hole, lie, settings);
  if (!low || !settings) return straddle;
  if (straddle) return { ...straddle, low: low.height };

  const choice = settings.straddle;
  const aim = (choice && Math.hypot(choice.x - lie.x, choice.z - lie.z) < 0.001 ? choice.aim : undefined) ?? settings.aim;
  const a = aim * Math.PI / 180;
  const world = (x: number, f: number): Point => ({
    x: lie.x + x * Math.cos(a) + f * Math.sin(a),
    z: lie.z - x * Math.sin(a) + f * Math.cos(a),
  });
  const side = settings.style === "forehand" ? 1 : -1;
  return {
    side,
    aim,
    tree: { ...world(0, 20), scale: 0, pine: true },
    radius: 0,
    rear: world(-side * 0.14, -0.45),
    outer: world(side * 0.18, -0.02),
    release: { ...lie },
    low: low.height,
    kneelingOnly: true,
  };
}
