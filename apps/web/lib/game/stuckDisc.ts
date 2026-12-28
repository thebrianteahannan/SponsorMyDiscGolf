import { FT, basketOf, distance, headingTo, holeBounds, inWater, type Hole, type Point } from "./holes";
import type { Frame, Simulation } from "./physics";
import { terrainHeight } from "./terrain";
import { canopyRadius, nearbyTrees, treeShape } from "./treeCollision";
import { basketClearance } from "./raisedBasket";

export type StuckDisc = { tree: number; height: number; color: string };

/** A disc left in a tree, shared so its owner or another player can get it back. */
export type LostDisc = StuckDisc & { id: string; holeId: string; ownerId: string; ownerName: string; createdAt: string };

/** Disc retrievers reach this high. Taller trees need the stick-toss game. */
export const RETRIEVER_REACH = 16 * FT;
export const RETURN_REWARD = 15;
export const STUCK_MISSES = 5;

export const STUCK_CHANCE = 0.3;

/** Sometimes leaves a disc that flew into a tree's branches lodged there. */
export function stickInTree(hole: Hole, start: Point, sim: Simulation, color: string, rand: () => number = Math.random): Simulation {
  if (sim.outcome !== "landed" || sim.treeHits === 0 || sim.basketHit) return sim;
  const bounds = holeBounds(hole);
  const basket = basketOf(hole);
  for (let i = 1; i < sim.frames.length; i++) {
    const f = sim.frames[i];
    for (const j of nearbyTrees(hole, f.x, f.z)) {
      const tree = hole.trees[j];
      const dx = f.x - tree.x, dz = f.z - tree.z;
      if (Math.abs(dx) > 15 || Math.abs(dz) > 15) continue;
      const shape = treeShape(tree.scale, tree.pine, tree);
      const y = f.y - terrainHeight(hole, tree);
      const cy = (y - shape.canopyY) / shape.canopyH;
      const r = Math.hypot(dx, dz);
      if (Math.abs(cy) >= 1 || r >= canopyRadius(tree, cy, shape) || y < 2.2) continue;

      const clear = shape.trunk + 0.6;
      const h = r > 0.01 ? headingTo(tree, f) : headingTo(tree, start);
      const lie = r >= clear ? { x: f.x, z: f.z } : { x: tree.x + Math.sin(h) * clear, z: tree.z + Math.cos(h) * clear };
      if (hole.water.some((w) => inWater(lie, w, 0.3)) || distance(lie, basket) < basketClearance(hole) + 0.5) return sim;
      if (lie.x < bounds.minX || lie.x > bounds.maxX || lie.z < bounds.minZ || lie.z > bounds.maxZ) return sim;
      if (rand() >= STUCK_CHANCE) return sim;

      const frames: Frame[] = sim.frames.slice(0, i + 1);
      // Wobble in the branches and hold there for a moment.
      const hold = Math.ceil(1.2 / sim.dt);
      for (let k = 1; k <= hold; k++) {
        const fade = Math.max(0, 1 - k / (hold * 0.5));
        frames.push({ ...f, bank: 0.35 + Math.sin(k * 0.9) * 0.4 * fade, nose: 0.2 });
      }
      const height = f.y - terrainHeight(hole, lie);
      const result: Simulation = {
        ...sim,
        frames,
        rest: lie,
        next: { ...lie },
        carried: distance(start, lie),
        message: `Your disc is stuck in a tree ${Math.round(height / FT)} ft up! No penalty; play from beneath it.`,
        stuck: { tree: j, height, color },
      };
      delete result.tombstone;
      return result;
    }
  }
  return sim;
}
