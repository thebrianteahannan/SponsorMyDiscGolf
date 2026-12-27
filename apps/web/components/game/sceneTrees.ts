import * as THREE from "three";
import { createBarkTexture } from "@smdg/engine";
import { holeLength, pointAlong, randomGenerator, type Hole, type Tree } from "@/lib/game/holes";
import { treeShape } from "@/lib/game/physics";
import { canopyAt, canopyWidth, terrainHeight } from "@/lib/game/terrain";

export type ExtraFoliage = { tree: Tree; mesh: THREE.InstancedMesh; index: number };

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);

export function createSceneTrees(scene: THREE.Scene, hole: Hole, shadows: boolean) {
  const bark = createBarkTexture();
  const trunkGeometry = new THREE.CylinderGeometry(0.65, 1, 1, 8);
  const leafGeometry = new THREE.IcosahedronGeometry(1, 1);
  const pineGeometry = new THREE.ConeGeometry(1, 1, 9);
  const trunkMaterial = new THREE.MeshStandardMaterial({ map: bark, color: 0xc8b49b, roughness: 1 });
  const birchMaterial = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.9 });
  const leafMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true });
  const count = Math.max(1, hole.trees.length);
  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, count);
  const leaves = new THREE.InstancedMesh(leafGeometry, leafMaterial, count * 3);
  const pines = new THREE.InstancedMesh(pineGeometry, leafMaterial, count);
  const birchCount = hole.trees.filter((t) => t.kind === "birch").length;
  const birches = new THREE.InstancedMesh(trunkGeometry, birchMaterial, Math.max(1, birchCount));
  const overhangCount = hole.trees.filter((t) => t.kind === "overhanging").length;
  const willowCount = hole.trees.filter((t) => t.kind === "willow").length;

  // A flattened, irregular crown gives overhanging trees a low, level underside.
  const flatGeometry = new THREE.IcosahedronGeometry(1, 2);
  const fp = flatGeometry.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), y = fp.getY(i), z = fp.getZ(i);
    const horizontal = Math.hypot(x, z);
    // Flatten the underside while keeping the crown and edges irregular.
    const spread = horizontal > 0.001 ? Math.min(1, horizontal / 0.65) / horizontal : 0;
    const a = Math.atan2(z, x);
    const wobble = 0.96 + Math.sin(a * 5 + y * 3) * 0.04;
    fp.setXYZ(i, x * spread * wobble, y < 0 ? -1 + (y + 1) * 0.15 : y * 0.8, z * spread * wobble);
  }
  flatGeometry.computeVertexNormals();
  const overhangs = new THREE.InstancedMesh(flatGeometry, leafMaterial, Math.max(1, overhangCount));
  const strandGeometry = new THREE.ConeGeometry(1, 1, 6);
  const willows = new THREE.InstancedMesh(strandGeometry, leafMaterial, Math.max(1, willowCount * 12));
  const branches: { from: THREE.Vector3; to: THREE.Vector3; radius: number }[] = [];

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
    const branchMesh = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, branches.length);
    const up = new THREE.Vector3(0, 1, 0);
    branches.forEach((branch, i) => {
      const direction = branch.to.clone().sub(branch.from);
      dummy.position.copy(branch.from).add(branch.to).multiplyScalar(0.5);
      dummy.quaternion.setFromUnitVectors(up, direction.clone().normalize());
      dummy.scale.set(branch.radius, direction.length(), branch.radius);
      dummy.updateMatrix();
      branchMesh.setMatrixAt(i, dummy.matrix);
    });
    meshes.push(branchMesh);
  }

  for (const mesh of meshes) {
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
  return { bark, leaves, pines, extra };
}
