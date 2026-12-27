import { FT, basketOf, inWater, segmentDistance, type Hole, type Point, type Tree } from "./holes";
import { treeShape, type ThrowSettings } from "./physics";

export type StraddleSide = -1 | 1;
export type StraddleChoice = { side: StraddleSide; x: number; z: number; aim?: number };

export type Straddle = {
  side: StraddleSide;
  aim: number;
  tree: Tree;
  radius: number;
  rear: Point;
  outer: Point;
  release: Point;
  low?: number;
  kneelingOnly?: boolean;
};

export function getStraddle(hole: Hole, lie: Point, settings?: Pick<ThrowSettings, "aim" | "straddle">, includeOptional = false): Straddle | null {
  if (!settings || hole.trees.length === 0) return null;
  const basket = basketOf(hole);
  if (Math.hypot(basket.x - lie.x, basket.z - lie.z) <= 5 * FT) return null;

  const choice = settings.straddle;
  const selected = choice && Math.hypot(choice.x - lie.x, choice.z - lie.z) < 0.001 ? choice : undefined;
  const aim = selected?.aim ?? settings.aim;
  const a = aim * Math.PI / 180;
  const sin = Math.sin(a), cos = Math.cos(a);
  const local = (p: Point) => {
    const dx = p.x - lie.x, dz = p.z - lie.z;
    return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
  };
  const world = (x: number, f: number): Point => ({
    x: lie.x + x * cos + f * sin,
    z: lie.z - x * sin + f * cos,
  });

  let tree: Tree | null = null;
  let radius = 0;
  let closest = Infinity;
  for (const t of hole.trees) {
    const dx = t.x - lie.x, dz = t.z - lie.z;
    if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
    const shape = treeShape(t.scale, t.pine, t);
    const r = shape.trunk;
    const p = local(t);
    const d = Math.hypot(dx, dz);
    const overlaps = d < r + 0.65;
    const under = shape.canopyY - shape.canopyH < 1.9 && d < shape.canopyR + 0.2;
    const reach = under ? Math.max(r + 1.4, shape.canopyR + 0.2) : r + 1.4;
    const optionalReach = includeOptional || selected ? Math.max(reach, r + 3) : reach;
    const blocks = p.z >= -0.1 && p.z <= optionalReach && Math.abs(p.x) < r + 0.35;
    if ((overlaps || blocks) && d - r < closest) {
      tree = t;
      radius = r;
      closest = d - r;
    }
  }
  if (!tree) return null;

  const center = local(tree);
  const r = radius;
  const nearby = hole.trees.filter((t) => Math.hypot(t.x - lie.x, t.z - lie.z) < 4);

  function stance(side: StraddleSide) {
    let releaseX = center.x + side * (r + 0.52);
    if (releaseX * side < 0) releaseX = 0;
    const release = world(releaseX, 0);

    // Keep one foot directly behind the lie, clear of the trunk.
    const rearX = 0;
    let rearF = -0.2;
    for (let i = 0; i < nearby.length; i++) {
      let moved = false;
      for (const t of nearby) {
        const p = local(t);
        const clear = treeShape(t.scale, t.pine, t).trunk + 0.17;
        const dx = rearX - p.x;
        if (Math.abs(dx) >= clear) continue;
        const h = Math.sqrt(clear * clear - dx * dx);
        if (rearF > p.z - h && rearF < p.z + h) {
          rearF = p.z - h;
          moved = true;
        }
      }
      if (!moved) break;
    }

    let outerX = center.x + side * (r + 0.25);
    if ((outerX - rearX) * side < 0.65) outerX = rearX + side * 0.65;
    const outerF = Math.min(-0.05, Math.max(-0.3, center.z));
    return { rear: world(rearX, rearF), outer: world(outerX, outerF), release };
  }

  function score(side: StraddleSide) {
    const s = stance(side);
    const end = { x: s.release.x + sin * 8, z: s.release.z + cos * 8 };
    let value = Math.hypot(s.release.x - lie.x, s.release.z - lie.z) * 0.5;
    for (const t of hole.trees) {
      if (Math.abs(t.x - lie.x) > 12 || Math.abs(t.z - lie.z) > 12) continue;
      const clear = treeShape(t.scale, t.pine, t).trunk + 0.15;
      if (segmentDistance(t, s.release, end) < clear) value += 10;
      if (Math.hypot(t.x - s.outer.x, t.z - s.outer.z) < clear) value += 10;
    }
    if (hole.water.some((w) => inWater(s.outer, w) || inWater(s.release, w))) value += 10;
    return value;
  }

  const side: StraddleSide = selected?.side ?? (score(1) < score(-1) ? 1 : -1);
  return { side, aim, tree, radius: r, ...stance(side) };
}

export function lockStraddle(hole: Hole, lie: Point, settings: ThrowSettings): ThrowSettings {
  const stance = getStraddle(hole, lie, settings);
  if (!stance) return settings;
  return { ...settings, straddle: { side: stance.side, x: lie.x, z: lie.z, aim: stance.aim } };
}
