import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { createThrowRig } from "./throwAnimation";
import type { Point } from "@/lib/game/holes";
import { MULCH_WIDTH, TEE_PAD } from "@/components/game/teeMulch";

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

export const DIRT_DURATION = 4.2;

/** Crouch at the edge of the tee pad, rub a hand in the mulch, then rub both hands together. */
export function applyDirtRub(
  model: AvatarModel,
  rig: ReturnType<typeof createThrowRig>,
  tee: Point,
  bag: THREE.Object3D,
  t: number,
  view: THREE.Vector3,
  focus: THREE.Vector3,
) {
  // Use the side of the pad away from the disc bag.
  const side = bag.position.x >= tee.x ? -1 : 1;
  const outward = new THREE.Vector3(side, 0, 0);
  const across = new THREE.Vector3(0, 0, side);
  const player = new THREE.Vector3(tee.x + side * (TEE_PAD.width / 2 - 0.08), 0.08, -tee.z + 0.2);
  view.set(side * 0.8, 0, 0.6).normalize();

  const crouch = smooth(t / 0.7) * (1 - smooth((t - 2.2) / 0.6));
  const rub = THREE.MathUtils.clamp((t - 0.7) / 1.5, 0, 1);
  const together = smooth((t - 2.6) / 0.35) * (1 - smooth((t - 3.8) / 0.35));
  const h = model.height;

  model.group.position.copy(player);
  model.group.rotation.set(0, Math.atan2(-outward.x, -outward.z), 0);
  model.body.position.set(0, -0.03 - 0.45 * h * crouch, -0.15 * crouch);
  model.body.quaternion.identity();
  model.torso.rotation.set(-0.06 - 1.15 * crouch, 0, 0, "YXZ");
  model.head.rotation.set(0.2 * crouch - 0.25 * together, 0, 0);
  model.group.updateMatrixWorld(true);

  const point = (x: number, f: number, y: number) => player.clone().addScaledVector(across, x).addScaledVector(outward, f).setY(player.y + y);
  const width = model.arms[1].position.x / 0.27;
  const feet: [THREE.Vector3, THREE.Vector3] = [point(-0.17 * width, -0.08, 0.08), point(0.17 * width, -0.14, 0.08)];

  const sweep = Math.sin(rub * Math.PI * 6) * 0.1;
  const dirt = point(0.2 + sweep, 0.08 + MULCH_WIDTH * 0.6, 0.03);
  const handY = 0.1 + 0.98 * h;
  const clap = Math.sin(t * 18) * 0.04;
  const rightHand = point(0.3 * width, 0.04, 0.92 * h).lerp(dirt, crouch).lerp(point(0.06, 0.34 * h + clap, handY), together);
  const leftHand = point(-0.3 * width, 0.04, 0.92 * h)
    .lerp(point(-0.2 * width, 0.25, 0.5 * h), crouch)
    .lerp(point(-0.06, 0.34 * h - clap, handY), together);
  const actual = rig.holdOut(rightHand, { feet, footYaw: [0.15, -0.15], leftHand, leftLift: 0 });

  focus.copy(player).addScaledVector(outward, 0.15 + 0.25 * crouch);
  focus.y = 0.1 + (1.0 - 0.3 * crouch) * h;
  return { hand: actual, rubbing: rub > 0 && rub < 1, together: together > 0.9 };
}
