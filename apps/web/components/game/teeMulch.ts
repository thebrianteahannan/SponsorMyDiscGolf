import * as THREE from "three";
import { FT, type Point } from "@/lib/game/holes";

export const TEE_PAD = { width: 1.5, length: 3 };
export const MULCH_WIDTH = FT;

/** A one-foot border of wood-chip mulch around the tee pad. */
export function addTeeMulch(scene: THREE.Scene, tee: Point, shadows: boolean) {
  const group = new THREE.Group();
  group.name = "tee-mulch";
  group.position.set(tee.x, 0, -tee.z);
  const w = TEE_PAD.width + MULCH_WIDTH * 2;
  const l = TEE_PAD.length + MULCH_WIDTH * 2;

  const bed = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.03, l),
    new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 1 }),
  );
  bed.position.y = 0.015;
  bed.receiveShadow = shadows;
  group.add(bed);

  const count = 900;
  const chips = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    count,
  );
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) {
    let x = 0, z = 0;
    do {
      x = (rand() - 0.5) * (w - 0.04);
      z = (rand() - 0.5) * (l - 0.04);
    } while (Math.abs(x) < TEE_PAD.width / 2 + 0.02 && Math.abs(z) < TEE_PAD.length / 2 + 0.02);
    dummy.position.set(x, 0.035 + rand() * 0.012, z);
    dummy.rotation.set((rand() - 0.5) * 0.5, rand() * Math.PI, (rand() - 0.5) * 0.5);
    dummy.scale.set(0.04 + rand() * 0.05, 0.012, 0.018 + rand() * 0.02);
    dummy.updateMatrix();
    chips.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.06 + rand() * 0.03, 0.45 + rand() * 0.2, 0.2 + rand() * 0.15, THREE.SRGBColorSpace);
    chips.setColorAt(i, color);
  }
  chips.receiveShadow = shadows;
  group.add(chips);
  scene.add(group);
}
