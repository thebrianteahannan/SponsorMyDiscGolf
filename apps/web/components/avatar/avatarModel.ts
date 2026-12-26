import * as THREE from "three";
import type { Avatar } from "@/lib/game/avatar";
import { addFacialHair } from "./facialHair";
import { createHairWithoutBangs } from "./hairGeometry";

/** Builds a character facing local -Z. */
export function createAvatarModel(avatar: Avatar, shadows = true) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const material = (color: string) => {
    let m = materials.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.78 });
      materials.set(color, m);
    }
    return m;
  };

  function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(geometry, material(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    parent.add(mesh);
    return mesh;
  }
  const sphere = (parent: THREE.Object3D, color: string, x: number, y: number, z: number, sx: number, sy = sx, sz = sx) => {
    const mesh = add(parent, new THREE.SphereGeometry(1, 20, 16), color, x, y, z);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  };
  const limb = (parent: THREE.Object3D, color: string, radius: number, length: number, y: number) =>
    add(parent, new THREE.CapsuleGeometry(radius, length, 6, 12), color, 0, y, 0);

  const width = avatar.build === "slim" ? 0.86 : avatar.build === "broad" ? 1.18 : 1;

  const legs: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.12 * width, 0.88, 0);
    body.add(leg);
    legs.push(leg);
    limb(leg, avatar.lower === "pants" ? avatar.pants : avatar.skin, 0.085, 0.55, -0.36);
    limb(leg, avatar.pants, 0.105, avatar.lower === "pants" ? 0.55 : 0.22, avatar.lower === "pants" ? -0.36 : -0.18);
    sphere(leg, avatar.shoes, 0, -0.8, -0.055, 0.1, 0.075, 0.17);
  }

  const torso = new THREE.Group();
  torso.position.y = 0.9;
  body.add(torso);
  const hips = sphere(torso, avatar.pants, 0, 0.02, 0, 0.22 * width, 0.14, 0.14);
  hips.castShadow = shadows;
  const chest = add(torso, new THREE.CylinderGeometry(0.23, 0.2, 0.55, 20), avatar.shirt, 0, 0.32, 0);
  chest.scale.set(width, 1, 0.62);
  sphere(torso, avatar.shirt, 0, 0.57, 0, 0.25 * width, 0.12, 0.145);
  add(torso, new THREE.CylinderGeometry(0.065, 0.07, 0.14, 12), avatar.skin, 0, 0.7, 0);

  const head = new THREE.Group();
  head.position.y = 0.88;
  torso.add(head);
  sphere(head, avatar.skin, 0, 0, 0, 0.16, 0.19, 0.16);
  sphere(head, avatar.skin, -0.16, 0, 0, 0.035, 0.05, 0.035);
  sphere(head, avatar.skin, 0.16, 0, 0, 0.035, 0.05, 0.035);
  sphere(head, avatar.skin, 0, -0.01, -0.155, 0.025, 0.035, 0.03);
  for (const side of [-1, 1]) {
    sphere(head, "#211b18", side * 0.058, 0.025, -0.148, 0.019, 0.024, 0.014);
  }
  const smile = add(head, new THREE.TorusGeometry(0.045, 0.009, 6, 16, Math.PI), "#704638", 0, -0.075, -0.145);
  smile.rotation.z = Math.PI;
  addFacialHair(head, avatar, add, smile);

  if (avatar.hairStyle !== "bald") {
    if (avatar.bangs === false) {
      add(head, createHairWithoutBangs(), avatar.hair, 0, 0, 0);
    } else {
      const cap = add(head, new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), avatar.hair, 0, 0.035, 0.012);
      cap.scale.set(0.17, 0.17, 0.17);
    }
    sphere(head, avatar.hair, 0, 0.015, 0.105, 0.15, 0.15, 0.075);
    if (avatar.hairStyle === "long") {
      sphere(head, avatar.hair, 0, -0.13, 0.105, 0.175, 0.27, 0.09);
      for (const side of [-1, 1]) sphere(head, avatar.hair, side * 0.145, -0.1, 0.025, 0.055, 0.22, 0.1);
    } else if (avatar.hairStyle === "curly") {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const lift = avatar.bangs === false ? 0.075 * Math.max(0, -Math.sin(a)) : 0;
        const radius = avatar.bangs === false && lift > 0 ? 0.135 - lift * 0.65 : 0.135;
        sphere(head, avatar.hair, Math.cos(a) * radius, 0.12 + (i % 2) * 0.025 + lift, Math.sin(a) * radius, 0.065);
      }
      sphere(head, avatar.hair, 0, 0.19, 0, 0.1);
    } else if (avatar.hairStyle === "ponytail") {
      sphere(head, avatar.hair, 0, 0.02, 0.2, 0.065, 0.07, 0.07);
      sphere(head, avatar.hair, 0, -0.12, 0.25, 0.065, 0.17, 0.065);
    }
  }

  if (avatar.hat === "cap") {
    const cap = add(head, new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), avatar.hatColor, 0, 0.09, 0);
    cap.position.y = 0.11;
    cap.scale.set(0.18, 0.13, 0.18);
    sphere(head, avatar.hatColor, 0, 0.115, -0.19, 0.15, 0.018, 0.15);
  } else if (avatar.hat === "beanie") {
    sphere(head, avatar.hatColor, 0, 0.12, 0, 0.18, 0.16, 0.18);
    const band = add(head, new THREE.CylinderGeometry(0.183, 0.183, 0.065, 24), avatar.hatColor, 0, 0.075, 0);
    band.scale.z = 1;
    sphere(head, avatar.hatColor, 0, 0.29, 0, 0.045);
  } else if (avatar.hat === "sunhat") {
    add(head, new THREE.CylinderGeometry(0.32, 0.32, 0.025, 32), avatar.hatColor, 0, 0.12, 0);
    add(head, new THREE.CylinderGeometry(0.15, 0.18, 0.15, 24), avatar.hatColor, 0, 0.2, 0);
  }

  if (avatar.glasses) {
    for (const side of [-1, 1]) {
      const lens = add(head, new THREE.TorusGeometry(0.043, 0.009, 6, 20), "#171717", side * 0.06, 0.025, -0.166);
      lens.scale.y = 0.85;
    }
    add(head, new THREE.BoxGeometry(0.035, 0.012, 0.012), "#171717", 0, 0.03, -0.17);
  }

  const arms: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.27 * width, 0.55, 0);
    torso.add(arm);
    sphere(arm, avatar.shirt, 0, -0.03, 0, 0.09, 0.12, 0.09);
    limb(arm, avatar.skin, 0.055, 0.42, -0.29);
    sphere(arm, avatar.skin, 0, -0.57, 0, 0.065);
    arm.rotation.z = side * 0.1;
    arms.push(arm);
  }

  const heldDisc = add(arms[1], new THREE.CylinderGeometry(0.13, 0.13, 0.018, 32), "#ffd23f", 0, -0.6, -0.06);

  function dispose() {
    const geometries = new Set<THREE.BufferGeometry>();
    group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }

  return { group, body, torso, head, arms, legs, heldDisc, dispose };
}

export type AvatarModel = ReturnType<typeof createAvatarModel>;
