import * as THREE from "three";
import { createBarkTexture } from "@smdg/engine";
import { holeLength, pointAlong, randomGenerator, type Hole, type Tree } from "@/lib/game/holes";
import { treeShape } from "@/lib/game/physics";
import { canopyAt, canopyWidth, terrainHeight } from "@/lib/game/terrain";
import { createBirchTexture, createFoliageGeometry, createTreeWind } from "./treeFoliage";
import { addCourseDressing } from "./sceneCourse";

export type ExtraFoliage = { tree: Tree; mesh: THREE.InstancedMesh; index: number };

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);

export function createSceneTrees(scene: THREE.Scene, hole: Hole, shadows: boolean) {
  const bark = createBarkTexture();
  const detail = hole.trees.length > 350 ? 0.6 : shadows ? 1 : 0.85;
  const wind = createTreeWind(scene, shadows);
  const birchTexture = createBirchTexture();
  const trunkGeometry = new THREE.CylinderGeometry(0.45, 1, 1, 10, 3);
  const tp = trunkGeometry.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    if (tp.getY(i) < -0.49) {
      tp.setX(i, tp.getX(i) * 1.2);
      tp.setZ(i, tp.getZ(i) * 1.2);
    }
  }
  trunkGeometry.computeVertexNormals();
  const leafGeometry = createFoliageGeometry("broadleaf", detail);
  const pineGeometry = createFoliageGeometry("pine", detail);
  const trunkMaterial = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 0.08, color: 0xd8c4ab, roughness: 1 });
  const birchMaterial = new THREE.MeshStandardMaterial({ map: birchTexture, color: 0xffffff, roughness: 0.9 });
  const leafMaterial = wind.material;
  leafMaterial.color.setRGB(1.45, 1.45, 1.35);
  const count = Math.max(1, hole.trees.length);
  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, count);
  const leaves = new THREE.InstancedMesh(leafGeometry, leafMaterial, count * 3);
  const pines = new THREE.InstancedMesh(pineGeometry, leafMaterial, count);
  const birchCount = hole.trees.filter((t) => t.kind === "birch").length;
  const birches = new THREE.InstancedMesh(trunkGeometry, birchMaterial, Math.max(1, birchCount));
  const overhangCount = hole.trees.filter((t) => t.kind === "overhanging").length;
  const willowCount = hole.trees.filter((t) => t.kind === "willow").length;

  // A flattened, irregular crown gives overhanging trees a low, level underside.
  const flatGeometry = createFoliageGeometry("flat", detail);
  const overhangs = new THREE.InstancedMesh(flatGeometry, leafMaterial, Math.max(1, overhangCount));
  const strandGeometry = createFoliageGeometry("willow", detail);
  const willows = new THREE.InstancedMesh(strandGeometry, leafMaterial, Math.max(1, willowCount * 12));
  const branches: { from: THREE.Vector3; to: THREE.Vector3; radius: number; birch?: boolean }[] = [];

  let leafCount = 0, pineCount = 0, trunkCount = 0, birchIndex = 0, overhangIndex = 0, willowIndex = 0;
  const dummy = new THREE.Object3D();
  const extra: ExtraFoliage[] = [];
  const setInstance = (mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    dummy.position.copy(vec(x, y, z));
    dummy.rotation.set(0, index * 1.7, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  };
  const addExtra = (tree: Tree, mesh: THREE.InstancedMesh, index: number, color: number) => {
    mesh.setColorAt(index, new THREE.Color(color));
    extra.push({ tree, mesh, index });
  };

  hole.trees.forEach((t, i) => {
    const shape = treeShape(t.scale, t.pine, t);
    const base = terrainHeight(hole, t);
    const trunkHeight = shape.canopyY;
    if (t.kind === "birch") {
      setInstance(birches, birchIndex++, t.x, base + trunkHeight / 2 - 0.1, t.z, shape.trunk, trunkHeight + 0.2, shape.trunk);
    } else {
      setInstance(trunks, trunkCount++, t.x, base + trunkHeight / 2, t.z, shape.trunk, trunkHeight, shape.trunk);
    }
    if (t.kind === "overhanging") {
      setInstance(overhangs, overhangIndex, t.x, base + shape.canopyY, t.z, shape.canopyR, shape.canopyH, shape.canopyR);
      addExtra(t, overhangs, overhangIndex++, [0x2f6b30, 0x386f32, 0x2a602c][i % 3]);
      for (let j = 0; j < 5; j++) {
        const a = j / 5 * Math.PI * 2 + i;
        branches.push({
          from: vec(t.x, base + shape.canopyY - shape.canopyH * 0.9, t.z),
          to: vec(t.x + Math.cos(a) * shape.canopyR * 0.8, base + shape.canopyY - shape.canopyH * 0.65, t.z + Math.sin(a) * shape.canopyR * 0.8),
          radius: shape.trunk * 0.35,
        });
      }
    } else if (t.pine) {
      setInstance(pines, pineCount, t.x, base + shape.canopyY, t.z, shape.canopyR, shape.canopyH * 2, shape.canopyR);
      pines.setColorAt(pineCount++, new THREE.Color(i % 2 ? 0x245c3b : 0x2c6840));
    } else {
      const offsets = [[0, 0, 0, 0.82], [0.38, -0.12, 0.15, 0.62], [-0.32, 0.15, -0.2, 0.65]];
      const colors = t.kind === "birch" ? [0x8aa84b, 0x9bb65a, 0x7d9c43]
        : t.kind === "oak" ? [0x2c5d27, 0x356b2b, 0x285222]
        : t.kind === "willow" ? [0x6f9140, 0x7b9b48, 0x638638]
        : [0x397d35, 0x478b3b, 0x2f6e32];
      offsets.forEach(([ox, oy, oz, size], j) => {
        const willow = t.kind === "willow";
        setInstance(
          leaves, leafCount,
          t.x + ox * shape.canopyR, base + shape.canopyY + (willow ? 0.45 + oy * 0.3 : oy) * shape.canopyH, t.z + oz * shape.canopyR,
          shape.canopyR * size, shape.canopyH * size * (willow ? 0.55 : 1), shape.canopyR * size,
        );
        leaves.setColorAt(leafCount++, new THREE.Color(colors[(i + j) % 3]));
      });
      offsets.forEach(([ox, oy, oz], j) => {
        const a = i * 2.4 + j * 2.1;
        const bx = j === 0 ? Math.cos(a) * 0.3 : ox;
        const bz = j === 0 ? Math.sin(a) * 0.3 : oz;
        branches.push({
          from: vec(t.x, base + shape.canopyY - shape.canopyH * (0.85 - j * 0.15), t.z),
          to: vec(t.x + bx * shape.canopyR * 1.3, base + shape.canopyY + oy * shape.canopyH + shape.canopyH * 0.15, t.z + bz * shape.canopyR * 1.3),
          radius: shape.trunk * 0.3,
          birch: t.kind === "birch",
        });
      });
      if (t.kind === "willow") {
        for (let j = 0; j < 12; j++) {
          const a = j / 12 * Math.PI * 2;
          const r = shape.canopyR * (j % 2 ? 0.62 : 0.82);
          const h = shape.canopyH * (j % 3 === 0 ? 1.55 : 1.3);
          setInstance(willows, willowIndex, t.x + Math.cos(a) * r, base + shape.canopyY + shape.canopyH * 0.55 - h / 2, t.z + Math.sin(a) * r,
            shape.canopyR * 0.2, h, shape.canopyR * 0.2);
          addExtra(t, willows, willowIndex++, colors[j % 3]);
        }
      }
    }
  });
  trunks.count = trunkCount;
  leaves.count = leafCount;
  pines.count = pineCount;
  birches.count = birchIndex;
  overhangs.count = overhangIndex;
  willows.count = willowIndex;

  const meshes: THREE.InstancedMesh[] = [trunks, leaves, pines];
  if (birchCount) meshes.push(birches);
  if (overhangCount) meshes.push(overhangs);
  if (willowCount) meshes.push(willows);

  if (hole.canopy) {
    const length = holeLength(hole);
    const width = canopyWidth(hole);
    const rand = randomGenerator(731);
    const patches: { x: number; z: number; sx: number; sz: number }[] = [];
    const spacing = 3.2;
    const rows = Math.max(1, Math.ceil(width / spacing));
    for (let along = 2; along < length; along += spacing) {
      const p = pointAlong(hole.path, along / length);
      for (let row = 0; row < rows; row++) {
        const side = -width / 2 + (row + 0.5) * width / rows;
        const x = p.x + Math.cos(p.heading) * side + (rand() - 0.5) * 0.8;
        const z = p.z - Math.sin(p.heading) * side + (rand() - 0.5) * 0.8;
        if (canopyAt(hole, { x, z })) patches.push({ x, z, sx: 2.5 + rand() * 0.7, sz: 2.5 + rand() * 0.7 });
      }
    }
    const ceiling = new THREE.InstancedMesh(flatGeometry, leafMaterial, Math.max(1, patches.length));
    ceiling.name = "overhanging-canopy";
    patches.forEach((p, i) => {
      setInstance(ceiling, i, p.x, terrainHeight(hole, p) + hole.canopy!.height + 1.1, p.z, p.sx, 1.1, p.sz);
      const proxy: Tree = { x: p.x, z: p.z, scale: 0.8, pine: false, kind: "overhanging", clearance: hole.canopy!.height };
      addExtra(proxy, ceiling, i, [0x2d652e, 0x356f31, 0x285b2b, 0x3d7835][i % 4]);
    });
    ceiling.count = patches.length;
    meshes.push(ceiling);

  }

  if (branches.length) {
    const branchGeometry = new THREE.CylinderGeometry(0.2, 1, 1, 7);
    const up = new THREE.Vector3(0, 1, 0);
    for (const birch of [false, true]) {
      const group = branches.filter((branch) => Boolean(branch.birch) === birch);
      if (!group.length) continue;
      const branchMesh = new THREE.InstancedMesh(branchGeometry, birch ? birchMaterial : trunkMaterial, group.length);
      group.forEach((branch, i) => {
        const direction = branch.to.clone().sub(branch.from);
        dummy.position.copy(branch.from).add(branch.to).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(up, direction.clone().normalize());
        dummy.scale.set(branch.radius, direction.length(), branch.radius);
        dummy.updateMatrix();
        branchMesh.setMatrixAt(i, dummy.matrix);
      });
      meshes.push(branchMesh);
    }
  }

  for (const mesh of meshes) {
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    if (mesh.material === leafMaterial) wind.attach(mesh);
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += 1.5;
    scene.add(mesh);
  }
  const floors = addCourseDressing(scene, hole, shadows, bark);
  return {
    bark, leaves, pines, extra,
    update: wind.update,
    dispose() {
      wind.dispose();
      birchTexture.dispose();
      floors.forEach((texture) => texture.dispose());
    },
  };
}
