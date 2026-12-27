import type { Hole, Point, Terrain, TreeType } from "./holes";

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function pathDistance(p: Point, path: Point[]) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = dx * dx + dz * dz;
    const t = len ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / len, 0, 1) : 0;
    best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t));
  }
  return best;
}

export const TREE_TYPES: { id: TreeType; label: string; color: string }[] = [
  { id: "deciduous", label: "Deciduous", color: "#173f22" },
  { id: "pine", label: "Pine", color: "#123b27" },
  { id: "birch", label: "Birch", color: "#6f8f45" },
  { id: "oak", label: "Oak", color: "#2d5a20" },
  { id: "willow", label: "Willow", color: "#527d32" },
  { id: "overhanging", label: "Overhanging", color: "#8a6d32" },
];

export function isTreeType(v: unknown): v is TreeType {
  return TREE_TYPES.some((t) => t.id === v);
}

export function hasTerrain(hole?: Hole | null): boolean {
  const t = hole?.terrain;
  return Boolean(t && (t.elevation || t.undulation || t.mounds?.length));
}

const smooth = (v: number) => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};

export function terrainHeight(hole: Hole | undefined | null, p: Point): number {
  if (!hole || !hasTerrain(hole)) return 0;
  const terrain = hole.terrain!;
  const path = hole.path;
  let best = Infinity, along = 0, total = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const len = Math.sqrt(len2);
    const t = len2 ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / len2, 0, 1) : 0;
    const d = (p.x - a.x - dx * t) ** 2 + (p.z - a.z - dz * t) ** 2;
    if (d < best) {
      best = d;
      along = total + len * t;
    }
    total += len;
  }
  const flat = Math.min(4, total * 0.15);
  const t = total > flat ? clamp((along - flat) / (total - flat), 0, 1) : 0;
  let h = terrain.elevation * t;
  if (terrain.undulation) {
    const waves = Math.max(1, Math.round(total / 45));
    const lateral = Math.sin((p.x - path[0].x) / 18) * Math.sin((p.z - path[0].z) / 23);
    h += terrain.undulation * (Math.sin(t * Math.PI * 2 * waves) * Math.sin(t * Math.PI)
      + 0.35 * lateral * smooth(t * 5));
  }
  for (const m of terrain.mounds ?? []) {
    const d = Math.hypot(p.x - m.x, p.z - m.z) / m.radius;
    if (d < 1) h += m.height * (1 - smooth(d));
  }
  // Keep the tee area level.
  const teeDistance = Math.hypot(p.x - path[0].x, p.z - path[0].z);
  return h * smooth((teeDistance - 2) / 5);
}

export function canopyAt(hole: Hole, p: Point): boolean {
  if (!hole.canopy) return false;
  const tee = hole.path[0], basket = hole.path[hole.path.length - 1];
  if (Math.hypot(p.x - tee.x, p.z - tee.z) < 3) return false;
  if (Math.hypot(p.x - basket.x, p.z - basket.z) < 4) return false;
  return pathDistance(p, hole.path) <= canopyWidth(hole) / 2;
}

export function canopyWidth(hole: Hole) {
  return hole.fairwayWidth + 8;
}

export function parseTerrain(v: unknown): Terrain | undefined {
  if (!v || typeof v !== "object") return undefined;
  const t = v as Record<string, unknown>;
  const n = (x: unknown, min: number, max: number): x is number =>
    typeof x === "number" && Number.isFinite(x) && x >= min && x <= max;
  if (!n(t.elevation, -40, 40) || !n(t.undulation, 0, 15)) return undefined;
  const mounds = Array.isArray(t.mounds) ? t.mounds.slice(0, 40).flatMap((m: unknown) => {
    if (!m || typeof m !== "object") return [];
    const o = m as Record<string, unknown>;
    return n(o.x, -1000, 1000) && n(o.z, -1000, 1000) && n(o.height, -15, 15) && n(o.radius, 1, 60)
      ? [{ x: o.x, z: o.z, height: o.height, radius: o.radius }] : [];
  }) : [];
  return { elevation: t.elevation, undulation: t.undulation, ...(mounds.length ? { mounds } : {}) };
}

export function hitsCeiling(hole: Hole, p: Point & { y: number }) {
  if (!hole.canopy || !canopyAt(hole, p)) return false;
  const bottom = terrainHeight(hole, p) + hole.canopy.height;
  return p.y >= bottom && p.y <= bottom + 2.4;
}
