import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { ThrowSettings } from "@/lib/game/physics";
import type { createThrowRig } from "./throwAnimation";
import { curve } from "./backhandAnimation";

// t, body yaw, hand offset from the right shoulder (right, up, forward),
// and the direction from the hand to the disc (right, forward).
type Key = [number, number, number, number, number, number, number];

// Standstill backhand: reach back across the chest and rotate with both feet planted.
const SHORT: Key[] = [
  [0,    1.10, -0.35, -0.12,  0.27, -0.98, -0.20],
  [0.30, 1.30, -0.43, -0.10,  0.02, -0.98, -0.20],
  [0.60, 1.45, -0.40, -0.08, -0.28, -0.90, -0.44],
  [0.72, 1.40, -0.38, -0.08, -0.25, -0.90, -0.44],
  [0.86, 1.10, -0.25, -0.10,  0.12, -0.65,  0.76],
  [1.00, 0.65, -0.16, -0.02,  0.52,  0.00,  1.00],
  [1.18, 0.15,  0.10, -0.02,  0.50,  0.60,  0.80],
  [1.35, 0.10,  0.10, -0.12,  0.43,  0.60,  0.80],
  [1.55, 0.10,  0.08, -0.35,  0.25,  0.60,  0.80],
];

// Standstill forehand keeps the disc on the outside of the right side.
const SHORT_FOREHAND: Key[] = [
  [0,   -0.25,  0.12, -0.15,  0.40,  0.85,  0.53],
  [0.35, -0.60,  0.35, -0.12,  0.05,  0.95,  0.30],
  [0.70, -0.80,  0.38, -0.10, -0.20,  0.90, -0.44],
  [0.86, -0.50,  0.36, -0.08,  0.15,  0.80,  0.60],
  [1.00, -0.10,  0.05, -0.03,  0.53,  0.00,  1.00],
  [1.18,  0.20, -0.25,  0.00,  0.45, -0.40,  0.92],
  [1.55,  0.10,  0.05, -0.35,  0.25,  0.00,  1.00],
];

// Long putt: load the disc near the chest and swing upward toward the chains.
const LONG: Key[] = [
  [0,    0.65, -0.50,  0.10,  0.22, -1.00,  0.00],
  [0.35, 0.75, -0.43, -0.12,  0.02, -1.00,  0.00],
  [0.65, 0.85, -0.40, -0.20, -0.12, -0.95, -0.30],
  [0.75, 0.80, -0.40, -0.20, -0.10, -0.95, -0.30],
  [0.88, 0.45, -0.35, -0.05,  0.25, -0.55,  0.83],
  [1.00, 0.10, -0.20,  0.12,  0.48,  0.00,  1.00],
  [1.18, 0.00, -0.20,  0.20,  0.46,  0.00,  1.00],
  [1.38, 0.00, -0.20,  0.18,  0.45,  0.00,  1.00],
  [1.55, 0.00,  0.05, -0.35,  0.25,  0.00,  1.00],
];

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

export function applyStandstill(
  model: AvatarModel,
  holdOut: ReturnType<typeof createThrowRig>["holdOut"],
  settings: ThrowSettings | undefined,
  mode: "short" | "long",
  t: number,
  origin: THREE.Vector3,
  aim: number,
) {
  const forward = new THREE.Vector3(Math.sin(aim), 0, -Math.cos(aim));
  const right = new THREE.Vector3(Math.cos(aim), 0, Math.sin(aim));
  const forehand = mode === "short" && settings?.style === "forehand";
  const keys = mode === "long" ? LONG : forehand ? SHORT_FOREHAND : SHORT;
  const value = (i: number) => curve(keys.map((k) => [k[0], k[i]]), t);
  const yaw = value(1);
  const width = model.arms[1].position.x / 0.27;
  const lie = origin.clone().addScaledVector(right, 0.45);
  const point = (x: number, f: number, y: number) =>
    lie.clone().addScaledVector(right, x).addScaledVector(forward, f).setY(y);

  const bodyX = mode === "long" ? -0.05 : forehand ? -0.30 : 0.30;
  const bodyF = mode === "short" && !forehand ? -0.04 : -0.08;
  const load = smooth(t / 0.6) * (1 - smooth((t - 0.72) / 0.28));
  const transfer = smooth((t - 0.72) / 0.35);

  model.group.position.copy(lie);
  model.group.rotation.set(0, -aim, 0);
  model.body.position.set(bodyX, -0.035 - load * 0.07, -bodyF - transfer * 0.08);
  model.body.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

  const tiltWeight = smooth(t / 0.5) * (1 - smooth((t - 1.1) / 0.3));
  const hyzer = (settings?.hyzer ?? 0) * Math.PI / 180;
  const tilt = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    (forehand ? hyzer : -hyzer) * tiltWeight,
  );
  model.torso.quaternion.copy(model.body.quaternion.clone().invert().multiply(tilt).multiply(model.body.quaternion));
  model.head.rotation.set(0, -yaw * 0.9, 0);
  model.group.updateMatrixWorld(true);

  const shoulder = model.arms[1].getWorldPosition(new THREE.Vector3());
  const release = smooth((t - 0.8) / 0.2) * (1 - smooth((t - 1.1) / 0.3));
  const hand = shoulder.clone()
    .addScaledVector(right, value(2))
    .addScaledVector(forward, value(4));
  hand.y += value(3) + Math.sin((settings?.launch ?? 0) * Math.PI / 180) * 0.15 * release;

  const leftShoulder = model.arms[0].getWorldPosition(new THREE.Vector3());
  const leftHand = leftShoulder.clone()
    .addScaledVector(right, -0.22 - 0.12 * Math.sin(Math.PI * THREE.MathUtils.clamp(t / 1.55, 0, 1)))
    .addScaledVector(forward, 0.12);
  leftHand.y -= 0.36;

  const feet: [THREE.Vector3, THREE.Vector3] = mode === "short" && !forehand
    ? [
        point(bodyX - 0.10 * width, bodyF - 0.25, 0.08),
        point(bodyX + 0.12 * width, bodyF + 0.25, 0.08),
      ]
    : [
        point(bodyX - 0.14 * width, bodyF + (forehand ? 0.12 : 0.08), 0.08),
        point(bodyX + 0.14 * width, bodyF - (forehand ? 0.08 : 0.04), 0.08),
      ];
  const stanceYaw = mode === "long" ? 0.65 : forehand ? -0.25 : 1.0;
  const actualHand = holdOut(hand, {
    feet,
    footYaw: [stanceYaw, stanceYaw * 0.8],
    leftHand,
    leftLift: 0,
  });
  const grip = right.clone().multiplyScalar(value(5)).addScaledVector(forward, value(6)).normalize();
  return { hand: actualHand, grip };
}
