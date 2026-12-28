import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { createThrowRig, ThrowMode } from "./throwAnimation";
import type { SceneState } from "@/components/game/gameScene";
import { holdBackhandDisc } from "./backhandGrip";

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = THREE.MathUtils.lerp;

// Extend toward the target and lift the back foot three times, then hold the line.
function extension(time: number) {
  const cycle = 1.9;
  if (time >= cycle * 3) return { arm: 1, foot: 0 };
  const i = Math.floor(time / cycle);
  const t = time - i * cycle;
  const rise = smooth((t - 0.15) / 0.45);
  const lower = smooth((t - 1.25) / 0.45);
  return {
    arm: i === 2 ? rise : rise * (1 - lower),
    foot: rise * (1 - lower),
  };
}

export function applyIdleStance(
  model: AvatarModel,
  rig: ReturnType<typeof createThrowRig>,
  state: SceneState,
  disc: THREE.Group,
  mode: ThrowMode,
  time: number,
) {
  const a = state.aim * Math.PI / 180;
  const forward = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
  const right = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  const forehand = state.settings?.style === "forehand" && mode !== "jump" && mode !== "step";
  const putt = mode === "putt" || mode === "long" || mode === "jump" || mode === "step";
  const routine = !forehand && !putt;
  const { arm, foot } = routine
    ? mode === "short" ? { arm: 0.65, foot: 0 } : extension(time)
    : { arm: 1, foot: 0 };
  const width = model.arms[1].position.x / 0.27;

  const point = (x: number, f: number, y: number) =>
    new THREE.Vector3(state.lie.x, y, -state.lie.z)
      .addScaledVector(right, x)
      .addScaledVector(forward, f);

  model.group.position.set(state.lie.x, 0, -state.lie.z);
  model.group.rotation.set(0, -a, 0);

  // Turn left to bring the right shoulder and right foot toward the target.
  const yaw = routine ? mix(0.95, 1.20, arm) : forehand ? -0.25 : 0.65;
  const bodyX = routine ? 0.30 : forehand ? -0.30 : -0.05;
  const bodyF = routine ? -0.04 : -0.08;
  const hyzer = (state.settings?.hyzer ?? 0) * Math.PI / 180;
  model.body.position.set(bodyX + (routine ? 0.06 * foot : 0), -0.035, -bodyF);
  model.body.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  model.torso.quaternion.identity();
  if (routine) {
    // Bend slightly with the selected hyzer or anhyzer angle.
    const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -hyzer * 0.65 * arm);
    model.torso.quaternion.copy(model.body.quaternion.clone().invert().multiply(tilt).multiply(model.body.quaternion));
  }
  model.head.rotation.set(0, -yaw * 0.9, 0);
  model.group.updateMatrixWorld(true);

  // Backhand: hold the disc between 12 and 3 o'clock, in front of the chest.
  const clock = routine ? 0.20 : 0;
  const rim = forehand
    ? right.clone().multiplyScalar(-0.85).addScaledVector(forward, -0.53).normalize()
    : right.clone().multiplyScalar(Math.cos(clock)).addScaledVector(forward, Math.sin(clock)).normalize();

  const shoulder = model.arms[1].getWorldPosition(new THREE.Vector3());
  let hand: THREE.Vector3;
  if (routine) {
    const launch = (state.settings?.launch ?? 0) * Math.PI / 180;
    const extended = shoulder.clone()
      .addScaledVector(forward, 0.36)
      .addScaledVector(right, -0.36);
    extended.y = 1.42 * model.height + Math.sin(launch) * 0.15;
    const lowered = shoulder.clone()
      .addScaledVector(forward, 0.10)
      .addScaledVector(right, -0.43);
    lowered.y = 1.18 * model.height;
    hand = lowered.lerp(extended, arm);
  } else {
    hand = shoulder.clone()
      .addScaledVector(forward, forehand ? 0.40 : 0.22)
      .addScaledVector(right, forehand ? 0.12 : -0.50);
    hand.y = (forehand ? 1.30 : 1.55) * model.height;
  }

  const feet: [THREE.Vector3, THREE.Vector3] = routine
    ? [
        point(bodyX - 0.10, bodyF - 0.25 - 0.12 * foot, 0.08 + 0.24 * foot),
        point(bodyX + 0.12, bodyF + 0.25, 0.08),
      ]
    : [
        point(bodyX - 0.14 * width, bodyF + (forehand ? 0.12 : 0.08), 0.08),
        point(bodyX + 0.14 * width, bodyF - (forehand ? 0.08 : 0.04), 0.08),
      ];

  const leftShoulder = model.arms[0].getWorldPosition(new THREE.Vector3());
  const leftHand = leftShoulder.clone()
    .addScaledVector(right, routine ? -0.22 - 0.10 * arm : -0.12)
    .addScaledVector(forward, routine ? -0.08 : 0.12);
  leftHand.y -= routine ? 0.46 - 0.08 * arm : 0.46;

  const actualHand = rig.holdOut(hand, {
    feet,
    footYaw: routine ? [yaw * 0.85, yaw * 0.65] : [yaw, yaw],
    leftHand,
    leftLift: foot,
    // Keep the elbow up so the forearm stays near the plane of the disc.
    elbow: routine ? right.clone().multiplyScalar(0.8).addScaledVector(forward, 0.4).setY(-0.35) : undefined,
  });

  if (routine) {
    holdBackhandDisc(disc, rig.rightHand, rim.clone().negate(), 0.7);
    return;
  }

  // Apply the disc's own orientation so the hand stays on its rim.
  // Keep the wrist just outside the rim so the fingers can wrap around it.
  const offset = new THREE.Vector3(rim.dot(right), 0, -rim.dot(forward))
    .multiplyScalar(-0.345)
    .setY(0.018)
    .applyQuaternion(disc.quaternion);
  disc.position.copy(actualHand).add(offset);
}
