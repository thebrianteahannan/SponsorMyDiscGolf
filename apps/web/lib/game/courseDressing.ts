import {
  basketOf, clamp, distance, hashString, holeLength, inWater, pathDistance, pointAlong, randomGenerator, teeOf,
  type Hole, type Point,
} from "./holes";
import { terrainHeight } from "./terrain";

export type Bush = { x: number; z: number; r: number; h: number };
export type GroundPatch = { x: number; z: number; rx: number; rz: number; rotation: number; kind: "dirt" | "sand" };
export type Limb = {
  x0: number; z0: number; y0: number;
  x1: number; z1: number; y1: number;
  radius: number;
  leaves: number;
  banyan: boolean;
};
export type CourseDressing = { bushes: Bush[]; patches: GroundPatch[]; limbs: Limb[]; region: string };

const cache = new WeakMap<Hole, CourseDressing>();
const round = (n: number) => Math.round(n * 100) / 100;

export function holeRegion(holeId: string) {
  if (holeId.includes("2573194906") || holeId.includes("6820721620")) return "florida";
  if (holeId.includes("7903697194")) return "northeast";
  if (holeId.includes("581337514")) return "southeast";
  return "woods";
}

export function courseDressing(hole: Hole): CourseDressing {
  const hit = cache.get(hole);
  if (hit) return hit;
  const built = build(hole);
  cache.set(hole, built);
  return built;
}

function nearestOnPath(p: Point, path: Point[]) {
  let best = path[0], bestD = Infinity;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = dx * dx + dz * dz;
    const t = len ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / len, 0, 1) : 0;
    const q = { x: a.x + dx * t, z: a.z + dz * t };
    const d = distance(p, q);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return { point: best, dist: bestD };
}

function build(hole: Hole): CourseDressing {
  const rand = randomGenerator(hashString(`${hole.id}:dress`) ^ 0x85ebca6b);
  const region = holeRegion(hole.id);
  const tee = teeOf(hole), basket = basketOf(hole);
  const edge = hole.fairwayWidth / 2;
  const length = holeLength(hole);
  const clear = (p: Point, teeGap: number, basketGap: number) =>
    distance(p, tee) > teeGap && distance(p, basket) > basketGap && !hole.water.some((w) => inWater(p, w, 1.2));

  const bushes: Bush[] = [];
  const bushTarget = 12 + Math.floor(rand() * 6);
  for (let attempt = 0; attempt < bushTarget * 10 && bushes.length < bushTarget; attempt++) {
    const along = pointAlong(hole.path, 0.06 + rand() * 0.88);
    const side = rand() < 0.5 ? -1 : 1;
    const out = edge * (0.72 + rand() * 0.2) + 0.4 + rand() * 4.5;
    const bush: Bush = {
      x: round(along.x + Math.cos(along.heading) * side * out),
      z: round(along.z - Math.sin(along.heading) * side * out),
      r: round((region === "florida" ? 0.95 : 0.7) + rand() * 0.65),
      h: round((region === "florida" ? 0.55 : 0.75) + rand() * 0.55),
    };
    if (!clear(bush, 5.5, 3.6)) continue;
    if (bushes.some((b) => distance(b, bush) < b.r + bush.r + 0.5)) continue;
    if (hole.trees.some((t) => distance(t, bush) < 0.8)) continue;
    bushes.push(bush);
  }

  const patches: GroundPatch[] = [];
  const teeWear = pointAlong(hole.path, Math.min(0.06, 4 / Math.max(length, 1)));
  patches.push({
    x: round(teeWear.x), z: round(teeWear.z),
    rx: 1.7, rz: 2.3, rotation: -teeWear.heading, kind: "dirt",
  });
  patches.push({
    x: round(basket.x), z: round(basket.z),
    rx: 2.3 + rand() * 0.5, rz: 2.5 + rand() * 0.5, rotation: rand() * Math.PI, kind: "dirt",
  });
  for (let i = 0; i < 2; i++) {
    const along = pointAlong(hole.path, 0.22 + rand() * 0.55);
    const side = rand() < 0.5 ? -1 : 1;
    const out = edge * 0.35 + rand() * edge * 0.4;
    const patch: GroundPatch = {
      x: round(along.x + Math.cos(along.heading) * side * out),
      z: round(along.z - Math.sin(along.heading) * side * out),
      rx: 1.6 + rand() * 1.8, rz: 2.2 + rand() * 2.4,
      rotation: -along.heading + (rand() - 0.5) * 0.6, kind: "dirt",
    };
    if (clear(patch, 8, 5) && pathDistance(patch, hole.path) < edge + 2) patches.push(patch);
  }

  const sandCount = region === "florida" ? 3 : 2;
  for (let i = 0; i < sandCount * 6 && patches.filter((p) => p.kind === "sand").length < sandCount; i++) {
    const along = pointAlong(hole.path, 0.18 + rand() * 0.62);
    const side = i % 2 === 0 ? -1 : 1;
    const out = edge + 1.2 + rand() * 3.5;
    const patch: GroundPatch = {
      x: round(along.x + Math.cos(along.heading) * side * out),
      z: round(along.z - Math.sin(along.heading) * side * out),
      rx: 2.4 + rand() * 2.2, rz: 3.2 + rand() * 2.8,
      rotation: -along.heading + (rand() - 0.5) * 0.4, kind: "sand",
    };
    if (!clear(patch, 7, 5)) continue;
    if (patches.some((p) => distance(p, patch) < 4)) continue;
    patches.push(patch);
  }

  const limbs: Limb[] = [];
  const ranked = hole.trees
    .map((tree, index) => ({ tree, index, near: nearestOnPath(tree, hole.path) }))
    .filter(({ tree, near }) => !tree.pine && tree.scale >= 1.05 && near.dist < edge + 11 && distance(tree, tee) > 12 && distance(near.point, tee) > 10)
    .sort((a, b) => Number(b.tree.kind === "oak") - Number(a.tree.kind === "oak") || a.near.dist - b.near.dist);

  const addLimb = (tree: (typeof ranked)[number]["tree"], toward: Point, reach: number, height: number, banyan: boolean) => {
    const dx = toward.x - tree.x, dz = toward.z - tree.z;
    const d = Math.hypot(dx, dz) || 1;
    const x1 = tree.x + (dx / d) * reach, z1 = tree.z + (dz / d) * reach;
    if (distance({ x: x1, z: z1 }, tee) < 7 || distance({ x: x1, z: z1 }, basket) < 2.4) return;
    const droop = 0.25 + rand() * 0.55;
    const leaves = rand() < 0.42 ? 0 : rand() < 0.72 ? 1 : 2;
    limbs.push({
      x0: tree.x, z0: tree.z, y0: terrainHeight(hole, tree) + height,
      x1: round(x1), z1: round(z1), y1: terrainHeight(hole, { x: x1, z: z1 }) + height - droop,
      radius: round((banyan ? 0.2 : 0.15) * tree.scale + 0.06),
      leaves, banyan,
    });
  };

  const used = new Set<number>();
  for (const item of ranked) {
    if (limbs.length >= 3) break;
    if (used.has(item.index)) continue;
    const cross = edge * (0.25 + rand() * 0.45);
    const reach = Math.min(13.5, item.near.dist + cross);
    if (reach < 4.5) continue;
    used.add(item.index);
    const banyan = region === "florida" && (item.tree.kind === "oak" || rand() < 0.55);
    addLimb(item.tree, item.near.point, reach, 2.5 + rand() * 1.5, banyan);
  }

  const nearBasket = ranked
    .filter((item) => distance(item.tree, basket) < 16 && distance(item.tree, basket) > 3.2)
    .sort((a, b) => distance(a.tree, basket) - distance(b.tree, basket));
  for (const item of nearBasket) {
    if (limbs.filter((limb) => distance({ x: limb.x1, z: limb.z1 }, basket) < 8).length >= 2) break;
    if (used.has(item.index) && rand() < 0.5) continue;
    const reach = Math.min(11, Math.max(4, distance(item.tree, basket) - 2.4));
    used.add(item.index);
    addLimb(item.tree, basket, reach, 2.15 + rand() * 1.1, region === "florida");
  }

  return { bushes, patches, limbs, region };
}

function inEllipse(p: Point, patch: GroundPatch) {
  const dx = p.x - patch.x, dz = p.z - patch.z;
  const c = Math.cos(patch.rotation), s = Math.sin(patch.rotation);
  const x = dx * c - dz * s, z = dx * s + dz * c;
  return (x / patch.rx) ** 2 + (z / patch.rz) ** 2 <= 1;
}

export function surfaceAt(hole: Hole, p: Point): "sand" | "dirt" | "grass" {
  const patches = courseDressing(hole).patches;
  if (patches.some((patch) => patch.kind === "sand" && inEllipse(p, patch))) return "sand";
  if (patches.some((patch) => patch.kind === "dirt" && inEllipse(p, patch))) return "dirt";
  return "grass";
}

export function groundDrag(hole: Hole, p: Point) {
  const surface = surfaceAt(hole, p);
  return surface === "sand" ? 8.4 : surface === "dirt" ? 5.1 : 4.5;
}

export function inBush(hole: Hole, p: Point) {
  return courseDressing(hole).bushes.some((bush) => Math.hypot(p.x - bush.x, p.z - bush.z) < bush.r * 0.82);
}

function hitsLimb(limb: Limb, p: Point & { y: number }) {
  const dx = limb.x1 - limb.x0, dz = limb.z1 - limb.z0;
  const len = dx * dx + dz * dz;
  const t = len ? clamp(((p.x - limb.x0) * dx + (p.z - limb.z0) * dz) / len, 0, 1) : 0;
  const x = limb.x0 + dx * t, z = limb.z0 + dz * t;
  const y = limb.y0 + (limb.y1 - limb.y0) * t;
  return Math.hypot(p.x - x, p.z - z) < limb.radius + 0.22 && Math.abs(p.y - y) < limb.radius + 0.38;
}

/** Bushes and sideways limbs, including bare oak and banyan branches. */
export function hitsBrush(hole: Hole, p: Point & { y: number }) {
  const dress = courseDressing(hole);
  const ground = terrainHeight(hole, p);
  if (dress.bushes.some((bush) => p.y - ground < bush.h && Math.hypot(p.x - bush.x, p.z - bush.z) < bush.r)) return true;
  return dress.limbs.some((limb) => hitsLimb(limb, p));
}

export function limbBottom(hole: Hole, lie: Point) {
  let bottom = Infinity;
  for (const limb of courseDressing(hole).limbs) {
    const dx = limb.x1 - limb.x0, dz = limb.z1 - limb.z0;
    const len = dx * dx + dz * dz;
    const t = len ? clamp(((lie.x - limb.x0) * dx + (lie.z - limb.z0) * dz) / len, 0, 1) : 0;
    const x = limb.x0 + dx * t, z = limb.z0 + dz * t;
    if (Math.hypot(lie.x - x, lie.z - z) > 2.4) continue;
    const y = limb.y0 + (limb.y1 - limb.y0) * t - limb.radius;
    bottom = Math.min(bottom, y - terrainHeight(hole, lie));
  }
  return bottom;
}
