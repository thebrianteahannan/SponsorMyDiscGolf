import { clamp, type Hole, type Point, type Tree } from "./holes";
import { terrainHeight } from "./terrain";

export function treeShape(scale: number, pine: boolean, tree?: Pick<Tree, "kind" | "clearance">) {
  if (tree?.kind === "birch") return { trunk: 0.16 * scale, canopyY: 5.2 * scale, canopyR: 1.15 * scale, canopyH: 2.3 * scale };
  if (tree?.kind === "oak") return { trunk: 0.42 * scale, canopyY: 3.8 * scale, canopyR: 2.65 * scale, canopyH: 1.5 * scale };
  if (tree?.kind === "willow") return { trunk: 0.3 * scale, canopyY: 3.1 * scale, canopyR: 2.2 * scale, canopyH: 2.2 * scale };
  if (tree?.kind === "overhanging") {
    const bottom = tree.clearance ?? 2.6;
    return { trunk: 0.32 * scale, canopyY: bottom + 1.1, canopyR: 3.6 * scale, canopyH: 1.1 };
  }
  return pine
    ? { trunk: 0.25 * scale, canopyY: 4.1 * scale, canopyR: 1.65 * scale, canopyH: 3.1 * scale }
    : { trunk: 0.28 * scale, canopyY: 4.1 * scale, canopyR: 1.85 * scale, canopyH: 1.65 * scale };
}

export function canopyRadius(tree: Tree, cy: number, shape = treeShape(tree.scale, tree.pine, tree)) {
  if (tree.kind === "overhanging") return shape.canopyR;
  return tree.pine
    ? shape.canopyR * clamp((1 - cy) / 2, 0, 1)
    : shape.canopyR * Math.sqrt(Math.max(0, 1 - cy * cy));
}

export function hitsTree(hole: Hole, tree: Tree, f: Point & { y: number }) {
  const dx = f.x - tree.x, dz = f.z - tree.z;
  if (Math.abs(dx) > 15 && !tree.kind) return false;
  const shape = treeShape(tree.scale, tree.pine, tree);
  const r = Math.hypot(dx, dz);
  if (r > Math.max(8, shape.canopyR)) return false;
  const y = f.y - terrainHeight(hole, tree);
  if (y < shape.canopyY && r < shape.trunk + 0.12) return true;
  const cy = (y - shape.canopyY) / shape.canopyH;
  return Math.abs(cy) < 1 && r < canopyRadius(tree, cy, shape);
}

const CELL = 12;
const indexes = new WeakMap<Tree[], { maxR: number; cells: Map<string, number[]>; all: number[] }>();

/** Spatial lookup keeps simulations fast on densely wooded holes. */
export function nearbyTrees(hole: Hole, x: number, z: number): number[] {
  const trees = hole.trees;
  let index = indexes.get(trees);
  if (!index) {
    const cells = new Map<string, number[]>();
    let maxR = 8;
    trees.forEach((t, i) => {
      const key = `${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`;
      const cell = cells.get(key);
      if (cell) cell.push(i);
      else cells.set(key, [i]);
      maxR = Math.max(maxR, treeShape(t.scale, t.pine, t).canopyR);
    });
    index = { maxR, cells, all: trees.map((_, i) => i) };
    indexes.set(trees, index);
  }
  if (trees.length <= 120 && index.maxR <= 8) return index.all;
  const result: number[] = [];
  const r = index.maxR;
  for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) {
    for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
      const cell = index.cells.get(`${cx},${cz}`);
      if (cell) result.push(...cell);
    }
  }
  return result.sort((a, b) => a - b);
}
