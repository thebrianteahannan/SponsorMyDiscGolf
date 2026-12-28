import { basketOf, headingTo, holeLength, inWater, pointAlong, segmentDistance, teeOf, type Hole, type Point } from "./holes";
import { terrainHeight } from "./terrain";

export type SponsorSign = {
  p: Point;
  toward: Point;
  width: number;
  height: number;
  /** Center height above the ground. */
  y: number;
  basket: boolean;
};

type Solid = SponsorSign & { nx: number; nz: number; base: number };

const cache = new WeakMap<Hole, Solid[]>();

/** The sponsor signs around the basket and along the fairway. Tee signs are left out. */
export function sponsorSigns(hole: Hole): Solid[] {
  const cached = cache.get(hole);
  if (cached) return cached;
  const signs: SponsorSign[] = [];
  const basket = basketOf(hole);
  const count = 8;
  const radius = 1.35;
  const start = headingTo(basket, hole.path.length > 1 ? hole.path[hole.path.length - 2] : teeOf(hole));
  for (let i = 0; i < count; i++) {
    const a = start + i * Math.PI * 2 / count;
    const p = { x: basket.x + Math.sin(a) * radius, z: basket.z + Math.cos(a) * radius };
    const toward = { x: basket.x + Math.sin(a) * 3, z: basket.z + Math.cos(a) * 3 };
    const width = 2 * radius * Math.tan(Math.PI / count);
    signs.push({ p, toward, width, height: width / 2, y: width / 4 + 0.03, basket: true });
  }

  const length = holeLength(hole);
  for (const fraction of [0.16, 0.36, 0.56, 0.76, 0.94]) {
    for (const side of [-1, 1]) {
      const candidates = [0, -4, 4, -8, 8].flatMap((shift) =>
        [1.5, 0, -1.5, -3].map((edge) => {
          const position = Math.min(fraction, Math.max(0, 1 - 3 / length)) + shift / Math.max(1, length);
          const along = pointAlong(hole.path, Math.max(0.05, Math.min(0.98, position)));
          const offset = Math.max(2, hole.fairwayWidth / 2 + edge);
          const p = {
            x: along.x + Math.cos(along.heading) * offset * side,
            z: along.z - Math.sin(along.heading) * offset * side,
          };
          const inward = {
            x: p.x - Math.cos(along.heading) * side * 10 - Math.sin(along.heading) * 12,
            z: p.z + Math.sin(along.heading) * side * 10 - Math.cos(along.heading) * 12,
          };
          const angle = headingTo(p, inward);
          const a = { x: p.x + Math.cos(angle) * 4, z: p.z - Math.sin(angle) * 4 };
          const b = { x: p.x - Math.cos(angle) * 4, z: p.z + Math.sin(angle) * 4 };
          const trees = hole.trees.filter((tree) => segmentDistance(tree, a, b) < tree.scale * 1.6).length;
          const water = [a, p, b].some((q) => hole.water.some((w) => inWater(q, w, 1)));
          return { p, inward, water, score: trees * 10 + Math.abs(shift) * 0.1 + Math.abs(1.5 - edge) * 0.3 };
        }),
      );
      const chosen = candidates.filter((c) => !c.water).sort((a, b) => a.score - b.score)[0];
      if (chosen) signs.push({ p: chosen.p, toward: chosen.inward, width: 8, height: 2, y: 1.05, basket: false });
    }
  }

  const solids = signs.map((s) => {
    const angle = headingTo(s.p, s.toward);
    return { ...s, nx: Math.sin(angle), nz: Math.cos(angle), base: terrainHeight(hole, s.p) };
  });
  cache.set(hole, solids);
  return solids;
}

const DISC = 0.2;

/** Finds a sponsor sign the disc runs into while moving from one point to the next. */
export function hitSponsorSign(hole: Hole, from: Point, to: Point & { y: number }) {
  const signs = sponsorSigns(hole);
  for (let i = 0; i < signs.length; i++) {
    const s = signs[i];
    const dx = to.x - s.p.x, dz = to.z - s.p.z;
    const reach = s.width / 2 + 1.5;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    const h = to.y - s.base;
    if (h < s.y - s.height / 2 - 0.04 || h > s.y + s.height / 2 + 0.04) continue;
    const before = (from.x - s.p.x) * s.nx + (from.z - s.p.z) * s.nz;
    const after = dx * s.nx + dz * s.nz;
    const side = before >= 0 ? 1 : -1;
    if (after * side > DISC || (after - before) * side >= 0) continue;
    const along = dx * s.nz - dz * s.nx;
    if (Math.abs(along) > s.width / 2 + DISC * 0.5) continue;
    const push = side * (DISC + 0.02) - after;
    return { index: i, nx: s.nx * side, nz: s.nz * side, x: to.x + s.nx * push, z: to.z + s.nz * push };
  }
  return null;
}

export const signHitId = (index: number) => -100 - index;

/** Bounces a flying disc off a sponsor sign the same way it bounces off a tree trunk. */
export function bounceOffSign(hole: Hole, from: Point, x: number, y: number, z: number, vx: number, vz: number) {
  const hit = hitSponsorSign(hole, from, { x, y, z });
  if (!hit) return null;
  const dot = vx * hit.nx + vz * hit.nz;
  return {
    id: signHitId(hit.index),
    x: hit.x,
    z: hit.z,
    vx: dot < 0 ? (vx - 2 * dot * hit.nx) * 0.18 : vx,
    vz: dot < 0 ? (vz - 2 * dot * hit.nz) * 0.18 : vz,
  };
}

export function obstacleMessage(hits: Set<number>, total: number) {
  const signs = [...hits].filter((id) => id <= -100).length;
  const trees = total - signs;
  const parts = [
    trees ? (trees === 1 ? "a tree" : `${trees} trees`) : "",
    signs ? (signs === 1 ? "a sponsor sign" : `${signs} sponsor signs`) : "",
  ].filter(Boolean);
  return `Hit ${parts.join(" and ")}.`;
}
