import * as THREE from "three";
import type { Hole, Point, Tree } from "@/lib/game/holes";
import { treeShape } from "@/lib/game/physics";
import type { SceneState } from "./gameScene";
import { hasTerrain, terrainHeight } from "@/lib/game/terrain";
import type { ExtraFoliage } from "./sceneTrees";

type Entry = {
  tree: Tree;
  mesh: THREE.InstancedMesh;
  index: number;
  matrix: THREE.Matrix4;
  ghost?: THREE.Mesh;
  faded: boolean;
};

type V = { x: number; y: number; z: number };

function intersects(tree: Tree, a: V, b: V, base = 0) {
  const shape = treeShape(tree.scale, tree.pine, tree);
  const rx = shape.canopyR * 1.05 + 0.25;
  const ry = shape.canopyH + 0.2;
  const ax = (a.x - tree.x) / rx;
  const ay = (a.y - base - shape.canopyY) / ry;
  const az = (a.z - tree.z) / rx;
  const dx = (b.x - a.x) / rx;
  const dy = (b.y - a.y) / ry;
  const dz = (b.z - a.z) / rx;
  const len = dx * dx + dy * dy + dz * dz;
  const t = len > 0 ? THREE.MathUtils.clamp(-(ax * dx + ay * dy + az * dz) / len, 0, 1) : 0;
  return (ax + dx * t) ** 2 + (ay + dy * t) ** 2 + (az + dz * t) ** 2 < 1;
}

// Fade only the foliage between the camera and the player or the line ahead.
export function createCanopyVisibility(
  scene: THREE.Scene,
  hole: Hole,
  leaves: THREE.InstancedMesh,
  pines: THREE.InstancedMesh,
  extra: ExtraFoliage[] = [],
) {
  const entries: Entry[] = [];
  let leaf = 0, pine = 0;
  const add = (tree: Tree, mesh: THREE.InstancedMesh, index: number) => {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(index, matrix);
    entries.push({ tree, mesh, index, matrix, faded: false });
  };
  for (const tree of hole.trees) {
    if (tree.pine) add(tree, pines, pine++);
    else if (tree.kind !== "overhanging") for (let j = 0; j < 3; j++) add(tree, leaves, leaf++);
  }
  for (const item of extra) add(item.tree, item.mesh, item.index);
  const bases = new Map<Tree, number>();
  for (const entry of entries) {
    if (!bases.has(entry.tree)) bases.set(entry.tree, terrainHeight(hole, entry.tree));
  }
  const uneven = hasTerrain(hole);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

  return {
    update(camera: THREE.Camera, state: SceneState, focus: (Point & { y: number }) | null, exploring = false) {
      const overview = state.camera === "overview";
      const c: V = { x: camera.position.x, y: camera.position.y, z: -camera.position.z };
      const a = state.aim * Math.PI / 180;
      const sin = Math.sin(a), cos = Math.cos(a);
      const targets: V[] = [];
      if (exploring) {
        // Keep the eye-level view natural, clearing only foliage directly around the camera.
      } else if (focus) {
        targets.push(focus);
      } else {
        targets.push({ x: state.lie.x, y: 1 + terrainHeight(hole, state.lie), z: state.lie.z });
        for (const f of [3, 7, 12, 20]) {
          for (const side of [-2, 0, 2]) {
            targets.push({
              x: state.lie.x + sin * f + cos * side,
              y: 1 + (uneven ? terrainHeight(hole, { x: state.lie.x + sin * f + cos * side, z: state.lie.z + cos * f - sin * side }) : 0),
              z: state.lie.z + cos * f - sin * side,
            });
          }
        }
      }

      // Nearby foliage at the sides of the camera can also cover much of the view.
      if (!overview) {
        camera.updateMatrixWorld();
        const anchor = focus ?? { x: state.lie.x, y: 1 + terrainHeight(hole, state.lie), z: state.lie.z };
        const range = exploring ? 1 : Math.hypot(anchor.x - c.x, anchor.y - c.y, anchor.z - c.z) + 2;
        for (const sx of [-0.85, -0.6, -0.35, 0, 0.35, 0.6, 0.85]) {
          for (const sy of [-0.5, -0.15, 0.2, 0.55]) {
            const direction = new THREE.Vector3(sx, sy, 0.5).unproject(camera).sub(camera.position).normalize();
            targets.push({
              x: c.x + direction.x * range,
              y: c.y + direction.y * range,
              z: c.z - direction.z * range,
            });
          }
        }
      }

      const blocked = new Map<Tree, boolean>();
      const changed = new Set<THREE.InstancedMesh>();
      for (const entry of entries) {
        let fade = blocked.get(entry.tree);
        if (fade === undefined) {
          fade = !overview && targets.some((target) => intersects(entry.tree, c, target, bases.get(entry.tree) ?? 0));
          if (!fade && !overview && !exploring && entry.mesh.name === "overhanging-canopy") {
            const anchor = focus ?? state.lie;
            const dx = entry.tree.x - anchor.x, dz = entry.tree.z - anchor.z;
            const forward = dx * sin + dz * cos;
            const side = Math.abs(dx * cos - dz * sin);
            fade = forward < 14 && side < 5 + Math.max(0, forward) * 0.15;
          }
          blocked.set(entry.tree, fade);
        }
        if (fade === entry.faded) continue;
        entry.faded = fade;
        if (fade) {
          if (!entry.ghost) {
            const source = entry.mesh.material as THREE.MeshStandardMaterial;
            const material = source.clone();
            material.onBeforeCompile = source.onBeforeCompile;
            material.transparent = true;
            material.opacity = entry.mesh.name === "overhanging-canopy" ? 0.06 : 0.16;
            material.alphaTest = source.alphaTest * material.opacity;
            material.depthWrite = false;
            const color = new THREE.Color();
            entry.mesh.getColorAt(entry.index, color);
            material.color.copy(color);
            const ghost = new THREE.Mesh(entry.mesh.geometry, material);
            ghost.matrixAutoUpdate = false;
            ghost.matrix.copy(entry.matrix);
            ghost.castShadow = entry.mesh.castShadow;
            ghost.customDepthMaterial = entry.mesh.customDepthMaterial;
            ghost.raycast = () => {};
            entry.ghost = ghost;
            scene.add(ghost);
          }
          entry.ghost.visible = true;
          entry.mesh.setMatrixAt(entry.index, hidden);
        } else {
          if (entry.ghost) entry.ghost.visible = false;
          entry.mesh.setMatrixAt(entry.index, entry.matrix);
        }
        changed.add(entry.mesh);
      }
      for (const mesh of changed) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
