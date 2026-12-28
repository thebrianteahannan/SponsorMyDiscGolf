import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { createThrowRig } from "./throwAnimation";
import type { SceneState } from "@/components/game/gameScene";
import type { Hole } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";
import { BAG } from "@/components/game/discBagModel";
import { BAG_DISC_RADIUS } from "@/components/game/bagDiscs";

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

/** Shared state between the disc picker and the player reaching into the bag. */
export type BagPick = { browsing: boolean; pull: { disc: THREE.Mesh; t: number } | null; hand: THREE.Vector3; side: number; hold?: () => void };
export const PULL_TIME = 1.35;

export function resetBagDiscs(bag: THREE.Object3D | undefined, taken?: string) {
  const pick = bag?.userData.pick as BagPick | undefined;
  if (pick?.browsing || pick?.pull) return;
  const discs = bag?.userData.discs as THREE.Mesh[] | undefined;
  discs?.forEach((d) => { d.position.copy(d.userData.home); d.quaternion.copy(d.userData.homeQ); d.scale.setScalar(1); d.visible = d.userData.discId !== taken; });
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
  const bagFront = new THREE.Vector3(0, 0, 1).applyQuaternion(bag.quaternion);
  const toLie = new THREE.Vector3(state.lie.x - bag.position.x, 0, -state.lie.z - bag.position.z);
  const side = toLie.dot(bagRight) > 0 ? -1 : 1;
  const pick = bag.userData.pick as BagPick | undefined;
  if (pick) pick.side = side;
  const offset = bagRight.clone().multiplyScalar(-side * BAG.stand).addScaledVector(bagFront, 0.08);
  const stand = bag.position.clone().add(offset);
  stand.y = ground(stand.x, stand.z);
  const toward = offset.clone().negate().setY(0).normalize();
  const across = new THREE.Vector3(-toward.z, 0, toward.x);
  model.group.position.copy(stand);
  model.group.rotation.set(0, Math.atan2(-toward.x, -toward.z), 0);

  const discs = (bag.userData.discs ?? []) as THREE.Mesh[];
  const pull = pick?.pull ?? null;
  const cycle = 3.6;
  const t = (time % cycle) / cycle;
  const index = Math.floor(time / cycle);
  const count = Math.max(1, discs.length);
  const target = (index * 3 + 1) % count;
  const previous = ((index - 1) * 3 + 1 + count * 3) % count;
  const browse = smooth(t / 0.35);
  const lift = smooth((t - 0.4) / 0.18) * (1 - smooth((t - 0.72) / 0.18));
  if (!pull && !pick?.browsing) discs.forEach((d, i) => {
    d.position.copy(d.userData.home);
    d.quaternion.copy(d.userData.homeQ);
    d.scale.setScalar(1);
    d.visible = true;
    if (i === target) d.position.y += lift * 0.12;
  });
  bag.updateMatrixWorld(true);

  const rise = pull ? smooth((pull.t - 0.5) / 0.55) : 0;
  const breathe = Math.sin(time * 2.2) * 0.012;
  model.body.position.set(0, -0.28 + 0.26 * rise + breathe, 0.04);
  model.body.quaternion.identity();
  model.torso.rotation.set(-1.1 + 1.0 * rise + (pull ? 0 : lift * 0.06), -side * 0.5 * rise, 0, "YXZ");
  model.head.rotation.set(0.15 - 0.35 * rise, 0, 0);
  model.group.updateMatrixWorld(true);

  const point = (x: number, f: number, y: number) => {
    const p = stand.clone().addScaledVector(across, x).addScaledVector(toward, f);
    p.y = ground(p.x, p.z) + y;
    return p;
  };
  const width = model.arms[1].position.x / 0.27;
  const feet: [THREE.Vector3, THREE.Vector3] = [point(-0.18 * width, 0.1, 0.08), point(0.18 * width, -0.12, 0.08)];

  const edge = (d: THREE.Mesh | undefined) => {
    const local = d ? new THREE.Vector3(-side * 0.05, d.position.y + BAG_DISC_RADIUS + 0.01, d.position.z) : new THREE.Vector3(0, 0.5, 0);
    const p = bag.localToWorld(local);
    p.y -= elevation;
    return p;
  };
  let hand: THREE.Vector3;
  if (pull) {
    const reach = smooth(pull.t / 0.4);
    const home = pull.disc.userData.home as THREE.Vector3;
    const grab = bag.localToWorld(new THREE.Vector3(home.x - side * 0.05, home.y + BAG_DISC_RADIUS + 0.01, home.z));
    grab.y -= elevation;
    // Lift straight up out of the bag before bringing the disc in.
    const out = smooth((pull.t - 0.42) / 0.3);
    grab.y += out * 0.3;
    const held = point(0.12, 0.4, 0.1 + 1.05 * model.height).addScaledVector(bagFront, 0.12);
    hand = point(0.15, 0.3, 0.7).lerp(grab, reach).lerp(held, smooth((pull.t - 0.65) / 0.45));
  } else {
    hand = edge(discs[previous]).lerp(edge(discs[target]), browse);
    hand.y += Math.sin(Math.PI * browse) * 0.05;
  }

  const leftHand = point(-0.2 * width, 0.24, 0.58 * model.height).lerp(point(-0.25 * width, 0.05, 0.8 * model.height), rise);
  const actual = rig.holdOut(hand, { feet, footYaw: [0.12, -0.12], leftHand, leftLift: 0 });
  if (pick) pick.hand.copy(actual).y += elevation;
  if (pull && pick?.hold) pick.hold();

  // Keep the hidden disc near the player so the throw menu anchors beside them.
  disc.position.copy(stand).addScaledVector(toward, 0.2);
  disc.position.y = stand.y + 1.3;
}
