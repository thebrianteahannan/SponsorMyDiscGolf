import {
  basketOf, distance, hashString, inWater, pointAlong, randomGenerator, teeOf, type Hole, type Point,
} from "./holes";

export type Flower = { x: number; z: number; h: number; color: number };
export type FlowerPatch = { x: number; z: number; flowers: Flower[] };
export type Nest = { x: number; z: number; kind: "yellowjacket" | "hornet" };
export type PollinatorLayout = { patches: FlowerPatch[]; nest: Nest | null };

const cache = new WeakMap<Hole, PollinatorLayout>();
const COLORS = [0xf0c93a, 0xf7f4ec, 0xd46ad8, 0xe56b86, 0xf0a03c, 0x7b6ad6];

export function pollinatorsFor(hole: Hole): PollinatorLayout {
  const hit = cache.get(hole);
  if (hit) return hit;
  const built = build(hole);
  cache.set(hole, built);
  return built;
}

function build(hole: Hole): PollinatorLayout {
  const seed = hashString(`${hole.id}:pollinators`);
  const rand = randomGenerator(seed);
  const tee = teeOf(hole), basket = basketOf(hole);
  const clear = (p: Point, teeGap: number, basketGap: number) =>
    distance(p, tee) > teeGap && distance(p, basket) > basketGap && !hole.water.some((w) => inWater(p, w, 1.2));

  const patches: FlowerPatch[] = [];
  if (seed % 3 !== 0) {
    const count = 2 + Math.floor(rand() * 2);
    for (let i = 0; i < count * 6 && patches.length < count; i++) {
      const along = pointAlong(hole.path, 0.12 + rand() * 0.7);
      const side = rand() < 0.5 ? -1 : 1;
      const out = hole.fairwayWidth / 2 + 0.8 + rand() * 3.2;
      const center = {
        x: along.x + Math.cos(along.heading) * side * out,
        z: along.z - Math.sin(along.heading) * side * out,
      };
      if (!clear(center, 7, 4.5)) continue;
      if (patches.some((p) => distance(p, center) < 8)) continue;
      const flowers: Flower[] = [];
      const n = 8 + Math.floor(rand() * 5);
      for (let f = 0; f < n; f++) {
        const a = rand() * Math.PI * 2;
        const r = rand() * 1.5;
        const flower = {
          x: center.x + Math.cos(a) * r,
          z: center.z + Math.sin(a) * r,
          h: 0.38 + rand() * 0.28,
          color: COLORS[Math.floor(rand() * COLORS.length)],
        };
        if (clear(flower, 5, 3.5)) flowers.push(flower);
      }
      if (flowers.length >= 5) patches.push({ ...center, flowers });
    }
  }

  let nest: Nest | null = null;
  if (seed % 14 === 0) {
    for (let i = 0; i < 16 && !nest; i++) {
      const along = pointAlong(hole.path, 0.28 + rand() * 0.46);
      const side = rand() < 0.5 ? -1 : 1;
      const out = hole.fairwayWidth / 2 + 1.1 + rand() * 2.4;
      const p = {
        x: along.x + Math.cos(along.heading) * side * out,
        z: along.z - Math.sin(along.heading) * side * out,
      };
      if (!clear(p, 14, 8)) continue;
      nest = { ...p, kind: rand() < 0.55 ? "yellowjacket" : "hornet" };
    }
  }
  return { patches, nest };
}
