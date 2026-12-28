import * as THREE from "three";
import { BASKET_SCALE, basketOf, headingTo, type Hole } from "@/lib/game/holes";
import { basketLift, pedestalRadius, pedestalTop } from "@/lib/game/raisedBasket";
import { terrainHeight } from "@/lib/game/terrain";

const UP = new THREE.Vector3(0, 1, 0);

/** Builds the tree, lighthouse, or wooden structure that holds up a raised basket. */
export function addRaisedBasketSupport(
  scene: THREE.Scene, hole: Hole, shadows: boolean, bark: THREE.Texture, leaves: THREE.InstancedMesh,
) {
  const raised = hole.raisedBasket;
  if (!raised) return;
  const basket = basketOf(hole);
  const group = new THREE.Group();
  group.name = "raised-basket";
  group.position.set(basket.x, terrainHeight(hole, basket), -basket.z);
  // Local -Z points away from the approach.
  const approach = headingTo(hole.path[hole.path.length - 2], basket);
  group.rotation.y = -approach;
  scene.add(group);

  const materials = new Map<number, THREE.MeshStandardMaterial>();
  const mat = (color: number) => {
    let m = materials.get(color);
    if (!m) materials.set(color, m = new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
    return m;
  };
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    group.add(mesh);
    return mesh;
  };
  const beam = (from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, material: THREE.Material) => {
    const dir = to.clone().sub(from);
    const mesh = add(new THREE.CylinderGeometry(r1, r0, dir.length(), 10), material);
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
    return mesh;
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const top = pedestalTop(hole);
  const radius = pedestalRadius(hole);

  if (raised.style === "lighthouse") {
    const bottomR = radius, topR = radius * 0.62;
    const deck = 0.14;
    const body = top - deck;
    const bands = Math.max(3, Math.round(body / 0.55));
    const r = (y: number) => bottomR + (topR - bottomR) * (y / body);
    for (let i = 0; i < bands; i++) {
      const y0 = body * i / bands, y1 = body * (i + 1) / bands;
      add(new THREE.CylinderGeometry(r(y1), r(y0), y1 - y0, 32), mat(i % 2 ? 0xc23b32 : 0xf2efe6), 0, (y0 + y1) / 2);
    }
    add(new THREE.CylinderGeometry(bottomR + 0.08, bottomR + 0.12, 0.3, 32), mat(0x77736c), 0, 0.05);
    add(new THREE.CylinderGeometry(topR + 0.16, topR + 0.08, deck, 32), mat(0x2c3238), 0, top - deck / 2);
    const rail = add(new THREE.TorusGeometry(topR + 0.13, 0.015, 6, 32), mat(0x2c3238), 0, top + 0.16);
    rail.rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), mat(0x2c3238), Math.cos(a) * (topR + 0.13), top + 0.08, Math.sin(a) * (topR + 0.13));
    }
    add(new THREE.BoxGeometry(0.22, 0.4, 0.06), mat(0x3b2a20), 0, 0.4, bottomR - 0.01);
    for (let y = 1.0; y < body - 0.3; y += 0.9) {
      add(new THREE.BoxGeometry(0.12, 0.18, 0.05), mat(0x24313d), 0, y, r(y));
    }
    return;
  }

  if (raised.style === "wood") {
    const timber = mat(0x8a5a32), dark = mat(0x6b4426), plank = mat(0xa8743f);
    const half = radius * 0.72;
    const post = 0.12;
    const deck = 0.1;
    const legTop = top - deck;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [cx, cz] of corners) {
      add(new THREE.BoxGeometry(post, legTop + 0.2, post), dark, cx * half, (legTop - 0.2) / 2, cz * half);
    }
    const levels = Math.max(1, Math.round(legTop / 1.1));
    for (let i = 0; i < 4; i++) {
      const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
      for (let l = 0; l < levels; l++) {
        const y0 = 0.15 + (legTop - 0.25) * l / levels, y1 = 0.15 + (legTop - 0.25) * (l + 1) / levels;
        beam(v(ax * half, y0, az * half), v(bx * half, y1, bz * half), 0.035, 0.035, timber);
        beam(v(bx * half, y0, bz * half), v(ax * half, y1, az * half), 0.035, 0.035, timber);
      }
    }
    const width = half * 2 + 0.2;
    const planks = 7;
    for (let i = 0; i < planks; i++) {
      const w = width / planks;
      add(new THREE.BoxGeometry(w - 0.012, deck, width), i % 2 ? plank : timber, -width / 2 + w * (i + 0.5), top - deck / 2);
    }
    return;
  }

  // Hanging from a tree: a trunk behind the basket with a limb reaching over it.
  const barkMat = new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 0.08, color: 0xd8c4ab, roughness: 1 });
  const basketTop = basketLift(hole) + 1.28 * BASKET_SCALE;
  const limbY = basketTop + 0.9;
  const trunk = v(2.4, 0, -1.8);
  const crownY = limbY + 2.2;
  beam(v(trunk.x, -0.3, trunk.z), v(trunk.x, crownY + 0.8, trunk.z), 0.42, 0.22, barkMat);
  const elbow = v(trunk.x * 0.5, limbY + 0.25, trunk.z * 0.5);
  beam(v(trunk.x, limbY - 0.5, trunk.z), elbow, 0.2, 0.14, barkMat);
  beam(elbow, v(-0.6, limbY - 0.05, 0.45), 0.14, 0.06, barkMat);
  add(new THREE.SphereGeometry(0.14, 10, 8), barkMat, elbow.x, elbow.y, elbow.z);
  beam(v(trunk.x, crownY - 0.4, trunk.z), v(trunk.x + 1.6, crownY + 0.6, trunk.z - 0.6), 0.14, 0.05, barkMat);
  beam(v(trunk.x, crownY - 0.2, trunk.z), v(trunk.x - 1.5, crownY + 0.7, trunk.z - 0.8), 0.14, 0.05, barkMat);

  const rope = mat(0x3a3d40);
  beam(v(0, basketTop, 0), v(0, limbY + 0.05, 0), 0.018, 0.018, rope);
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    beam(v(Math.cos(a) * 0.3 * BASKET_SCALE, basketTop - 0.08, Math.sin(a) * 0.3 * BASKET_SCALE), v(0, basketTop + 0.35, 0), 0.01, 0.01, rope);
  }

  const clumps = [
    [trunk.x, crownY + 0.9, trunk.z, 2.4],
    [trunk.x + 1.6, crownY + 0.6, trunk.z - 0.6, 1.8],
    [trunk.x - 1.5, crownY + 0.7, trunk.z - 0.8, 1.8],
    [trunk.x * 0.6, crownY + 0.3, trunk.z * 0.6, 1.4],
  ];
  const foliage = new THREE.InstancedMesh(leaves.geometry, leaves.material, clumps.length);
  foliage.customDepthMaterial = leaves.customDepthMaterial;
  const dummy = new THREE.Object3D();
  clumps.forEach(([x, y, z, s], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, i * 1.7, 0);
    dummy.scale.set(s, s * 0.8, s);
    dummy.updateMatrix();
    foliage.setMatrixAt(i, dummy.matrix);
    foliage.setColorAt(i, new THREE.Color([0x397d35, 0x478b3b, 0x2f6e32][i % 3]));
  });
  foliage.castShadow = shadows;
  foliage.receiveShadow = shadows;
  foliage.computeBoundingSphere();
  group.add(foliage);
}
