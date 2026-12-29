import { headingTo, inWater, teeOf, type Hole } from "./holes";
import { sponsorSigns } from "./sponsorSigns";
import { terrainHeight } from "./terrain";
import { treeShape } from "./treeCollision";

export type Perch = { x: number; y: number; z: number; yaw: number; kind: "branch" | "sign" | "bench" };
export type Bench = { x: number; z: number; yaw: number };

function teeSpot(hole: Hole, right: number, forward: number) {
  const tee = teeOf(hole);
  const heading = hole.path.length > 1 ? headingTo(tee, hole.path[1]) : 0;
  return {
    x: tee.x + Math.cos(heading) * right + Math.sin(heading) * forward,
    z: tee.z - Math.sin(heading) * right + Math.cos(heading) * forward,
    heading,
  };
}

/** A pair of benches just behind the tee pad. */
export function courseBenches(hole: Hole): Bench[] {
  return [[-4.2, -1.6], [4.5, -1.3]].map(([right, forward]) => {
    const spot = teeSpot(hole, right, forward);
    return { x: spot.x, z: spot.z, yaw: spot.heading };
  }).filter((bench) => !hole.water.some((water) => inWater(bench, water, 1)));
}

/** Places a bird can sit: a branch, the top of a sign, or a bench. */
export function birdPerches(hole: Hole): Perch[] {
  const perches: Perch[] = [];
  for (const tree of hole.trees) {
    if (tree.scale < 0.7 || hole.water.some((water) => inWater(tree, water, 1))) continue;
    const shape = treeShape(tree.scale, tree.pine, tree);
    const side = Math.atan2(tree.z, tree.x);
    const reach = Math.max(0.45, shape.canopyR * 0.52);
    perches.push({
      x: tree.x + Math.cos(side) * reach,
      z: tree.z + Math.sin(side) * reach,
      y: terrainHeight(hole, tree) + shape.canopyY * 0.74,
      yaw: side + Math.PI,
      kind: "branch",
    });
  }
  const signs: [number, number, number][] = [
    [-1.65, 2.0, 1.98],
    [2.4, 4.2, 1.22],
    [-3.7, 3.8, 1.22],
    [4.6, 4.2, 1.22],
    [-6.0, 4.2, 1.22],
    [-3.6, 10, 1.22],
    [4.0, 10, 1.22],
  ];
  for (const [right, forward, top] of signs) {
    const spot = teeSpot(hole, right, forward);
    perches.push({ x: spot.x, y: terrainHeight(hole, spot) + top, z: spot.z, yaw: spot.heading + Math.PI, kind: "sign" });
  }
  for (const sign of sponsorSigns(hole)) {
    if (sign.basket) continue;
    perches.push({
      x: sign.p.x,
      z: sign.p.z,
      y: sign.base + sign.y + sign.height / 2 + 0.04,
      yaw: Math.atan2(sign.nx, -sign.nz),
      kind: "sign",
    });
  }
  for (const bench of courseBenches(hole)) {
    perches.push({ x: bench.x, z: bench.z, y: terrainHeight(hole, bench) + 0.5, yaw: bench.yaw, kind: "bench" });
  }
  return perches;
}
