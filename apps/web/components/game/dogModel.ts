import * as THREE from "three";
import type { DogBreed } from "@/lib/game/dogGuide";

/** Builds a dog facing local -Z. */
export function createDogModel(breed: DogBreed, shadows: boolean) {
  const shape = breed.shape;
  const group = new THREE.Group();
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const geometries: THREE.BufferGeometry[] = [];
  const mat = (color: string) => {
    let m = materials.get(color);
    if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.82 }); materials.set(color, m); }
    return m;
  };
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = shadows;
    parent.add(mesh);
    return mesh;
  };
  const ball = (parent: THREE.Object3D, color: string, x: number, y: number, z: number, sx: number, sy = sx, sz = sx) =>
    add(parent, new THREE.SphereGeometry(1, 14, 10), color, x, y, z, sx, sy, sz);

  const body = new THREE.Group();
  group.add(body);
  const len = shape.length, legH = 0.28 * shape.leg, belly = legH + 0.12;
  const torso = add(body, new THREE.CapsuleGeometry(0.11, 0.28 * len, 4, 10), shape.coat, 0, belly, 0.02);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(1.05, 1, 0.85);
  ball(body, shape.belly, 0, belly - 0.05, 0.02, 0.09, 0.06, 0.16 * len);
  if (shape.saddle) ball(body, shape.mark, 0, belly + 0.08, 0.04, 0.1, 0.05, 0.16 * len);
  if (shape.spots) {
    for (let i = 0; i < 10; i++) ball(body, shape.mark, ((i % 3) - 1) * 0.05, belly + 0.04 + (i % 2) * 0.03, -0.12 + i * 0.03, 0.018);
  }

  const head = new THREE.Group();
  head.position.set(0, belly + 0.1, -0.22 * len);
  body.add(head);
  ball(head, shape.coat, 0, 0.02, 0, 0.09, 0.085, 0.09);
  ball(head, shape.mask ? shape.mark : shape.coat, 0, -0.01, -0.07 * shape.snout, 0.045, 0.04, 0.06 * shape.snout);
  ball(head, "#1a1410", 0, -0.005, -0.12 * shape.snout, 0.018, 0.014, 0.016);
  ball(head, "#f4f1ea", -0.035, 0.03, -0.07, 0.016);
  ball(head, "#f4f1ea", 0.035, 0.03, -0.07, 0.016);
  ball(head, "#1a1410", -0.035, 0.03, -0.082, 0.008);
  ball(head, "#1a1410", 0.035, 0.03, -0.082, 0.008);
  if (breed.id === "collie" || breed.id === "aussie") ball(head, shape.mark, 0, 0.04, -0.04, 0.03, 0.05, 0.04);

  for (const side of [-1, 1]) {
    if (shape.ear === "point" || shape.ear === "bat") {
      const ear = add(head, new THREE.ConeGeometry(shape.ear === "bat" ? 0.045 : 0.032, shape.ear === "bat" ? 0.12 : 0.09, 8), shape.coat, side * 0.055, 0.1, 0.01);
      ear.rotation.z = side * -0.15;
    } else if (shape.ear === "rose") {
      ball(head, shape.mark, side * 0.07, 0.04, 0.01, 0.03, 0.025, 0.04);
    } else {
      ball(head, shape.coat, side * 0.08, -0.02, 0.01, 0.03, 0.07, 0.025);
    }
  }

  const legs: THREE.Group[] = [];
  for (const [x, z] of [[-0.07, -0.1 * len], [0.07, -0.1 * len], [-0.07, 0.12 * len], [0.07, 0.12 * len]] as const) {
    const leg = new THREE.Group();
    leg.position.set(x, legH, z);
    body.add(leg);
    add(leg, new THREE.CapsuleGeometry(0.028, Math.max(0.04, legH - 0.06), 3, 8), shape.coat, 0, -legH * 0.45, 0);
    ball(leg, shape.belly, 0, -legH + 0.02, -0.015, 0.032, 0.018, 0.04);
    legs.push(leg);
  }

  const tail = new THREE.Group();
  tail.position.set(0, belly + 0.04, 0.2 * len);
  body.add(tail);
  if (shape.tail === "curl") {
    const curl = add(tail, new THREE.TorusGeometry(0.05, 0.018, 6, 12, Math.PI * 1.4), shape.coat, 0, 0.04, 0.02);
    curl.rotation.y = Math.PI / 2;
  } else if (shape.tail === "dock") {
    ball(tail, shape.coat, 0, 0.01, 0.03, 0.025, 0.025, 0.03);
  } else {
    const thick = shape.tail === "plume" ? 0.035 : 0.022;
    add(tail, new THREE.CapsuleGeometry(thick, shape.tail === "sickle" ? 0.12 : 0.16, 3, 8), shape.coat, 0, 0.02, 0.08).rotation.x = shape.tail === "sickle" ? 0.8 : -0.7;
  }

  group.scale.setScalar(shape.size);
  return {
    group, body, head, tail, legs,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

export type DogModel = ReturnType<typeof createDogModel>;
