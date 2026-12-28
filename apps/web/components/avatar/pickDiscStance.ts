import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { createThrowRig } from "./throwAnimation";
import type { SceneState } from "@/components/game/gameScene";
import type { Hole } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

export function resetBagDiscs(bag: THREE.Object3D | undefined) {
  const discs = bag?.userData.discs as THREE.Mesh[] | undefined;
  discs?.forEach((d) => { d.position.y = d.userData.baseY; });
}

// Lean over the disc bag and browse through the discs inside it.
export function applyPickDiscStance(
  model: AvatarModel,
  rig: ReturnType<typeof createThrowRig>,
  state: SceneState,
  disc: THREE.Group,
  bag: THREE.Object3D,
  time: number,
  hole?: Hole,
) {
  const elevation = terrainHeight(hole, state.lie);
  const ground = (x: number, z: number) => terrainHeight(hole, { x, z: -z }) - elevation;
  bag.updateMatrixWorld(true);
  const bagRight = new THREE.Vector3(1, 0, 0).applyQuaternion(bag.quaternion);
  const toLie = new THREE.Vector3(state.lie.x - bag.position.x, 0, -state.lie.z - bag.position.z);
  const side = toLie.dot(bagRight) > 0 ? -1 : 1;
  // Direction from the player toward the bag.
  const toward = bagRight.clone().multiplyScalar(side);
  const across = new THREE.Vector3(-toward.z, 0, toward.x);

  const stand = bag.position.clone().addScaledVector(toward, -0.98);
  stand.y = ground(stand.x, stand.z);
  model.group.position.copy(stand);
  model.group.rotation.set(0, Math.atan2(-toward.x, -toward.z), 0);

  const cycle = 3.6;
  const t = (time % cycle) / cycle;
  const index = Math.floor(time / cycle);
  const discs = (bag.userData.discs ?? []) as THREE.Mesh[];
  const count = Math.max(1, discs.length);
  const target = (index * 3 + 1) % count;
  const previous = ((index - 1) * 3 + 1 + count * 3) % count;
  const browse = smooth(t / 0.35);
  const lift = smooth((t - 0.4) / 0.18) * (1 - smooth((t - 0.72) / 0.18));
  discs.forEach((d, i) => { d.position.y = d.userData.baseY + (i === target ? lift * 0.16 : 0); });
  bag.updateMatrixWorld(true);

  const breathe = Math.sin(time * 2.2) * 0.012;
  model.body.position.set(0, -0.14 + breathe, 0.04);
  model.body.quaternion.identity();
  model.torso.rotation.set(-0.95 + lift * 0.08, 0, 0, "YXZ");
  model.head.rotation.set(0.12, 0, 0);
  model.group.updateMatrixWorld(true);

  const point = (x: number, f: number, y: number) => {
    const p = stand.clone().addScaledVector(across, x).addScaledVector(toward, f);
    p.y = ground(p.x, p.z) + y;
    return p;
  };
  const width = model.arms[1].position.x / 0.27;
  const feet: [THREE.Vector3, THREE.Vector3] = [point(-0.18 * width, 0.1, 0.08), point(0.18 * width, -0.12, 0.08)];

  const top = (i: number) => {
    const d = discs[i];
    const local = d ? new THREE.Vector3(-side * 0.06, d.position.y + 0.29, d.position.z) : new THREE.Vector3(0, 0.86, 0);
    const p = bag.localToWorld(local);
    p.y -= elevation;
    return p;
  };
  const hand = top(previous).lerp(top(target), browse);
  hand.y += Math.sin(Math.PI * browse) * 0.06;

  const leftHand = point(-0.2 * width, 0.24, 0.58 * model.height);
  rig.holdOut(hand, { feet, footYaw: [0.12, -0.12], leftHand, leftLift: 0 });

  // Keep the hidden disc near the player so the throw menu anchors beside them.
  disc.position.copy(stand).addScaledVector(toward, 0.2);
  disc.position.y = stand.y + 1.3;
}
