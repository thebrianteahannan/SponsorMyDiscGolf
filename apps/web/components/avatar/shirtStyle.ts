import * as THREE from "three";
import type { Avatar } from "@/lib/game/avatar";

type Add = (parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => THREE.Mesh;

function shade(color: string, amount: number) {
  const c = new THREE.Color(color);
  const hsl = c.getHSL({ h: 0, s: 0, l: 0 });
  c.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + (hsl.l < 0.2 ? Math.abs(amount) : amount), 0, 1));
  return `#${c.getHexString()}`;
}

/** Adds the collar and trim that distinguish a polo from a dry fit shirt. */
export function addShirtStyle(torso: THREE.Object3D, avatar: Avatar, add: Add, width: number, height: number, depth: number) {
  const neck = 0.57 * height;
  const trim = shade(avatar.shirt, avatar.shirtStyle === "polo" ? -0.18 : -0.12);
  // Front surface of the shoulders at a given offset.
  const front = (x: number, y: number) => {
    const q = 1 - (x / (0.25 * width)) ** 2 - ((y - neck) / 0.12) ** 2;
    const r = 0.2 + 0.03 * THREE.MathUtils.clamp((y - 0.045 * height) / (0.55 * height), 0, 1);
    const u = x / (r * width);
    const chest = y <= 0.595 * height && Math.abs(u) < 1 ? r * 0.62 * depth * Math.sqrt(1 - u * u) : 0;
    return -Math.max(chest, q > 0 ? 0.145 * depth * Math.sqrt(q) : 0);
  };

  if (avatar.shirtStyle === "polo") {
    const collar = add(torso, new THREE.CylinderGeometry(0.085, 0.11, 0.08, 20, 1, true, Math.PI * 0.15 + Math.PI, Math.PI * 1.7), trim, 0, neck + 0.12, 0);
    (collar.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    for (const side of [-1, 1]) {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(side * 0.11, 0.02);
      shape.lineTo(side * 0.075, -0.075);
      shape.closePath();
      const flap = add(torso, new THREE.ExtrudeGeometry(shape, { depth: 0.014, bevelEnabled: false }), trim, side * 0.01, neck + 0.135, -0.1);
      flap.rotation.set(0.6, 0, 0);
    }
    const length = 0.11;
    const y = neck + 0.045;
    const placket = add(torso, new THREE.BoxGeometry(0.045, length, 0.014), trim, 0, y, front(0, y) - 0.006);
    placket.rotation.x = Math.atan2(front(0, y + length / 2) - front(0, y - length / 2), length);
    for (const dy of [0.025, -0.025]) {
      const button = add(placket, new THREE.SphereGeometry(0.01, 8, 6), "#f4f1ea", 0, dy, -0.009);
      button.scale.z = 0.5;
    }
    return;
  }

  // Dry fit: a ribbed crew neck.
  const crew = add(torso, new THREE.TorusGeometry(0.078, 0.014, 8, 24), trim, 0, neck + 0.105, -0.01);
  crew.rotation.x = Math.PI / 2 - 0.25;
}
