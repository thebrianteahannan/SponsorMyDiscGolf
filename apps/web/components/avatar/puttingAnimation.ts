import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { ThrowSettings } from "@/lib/game/physics";
import type { createThrowRig } from "./throwAnimation";

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = THREE.MathUtils.lerp;

export function applyPutting(
  model: AvatarModel,
  holdOut: ReturnType<typeof createThrowRig>["holdOut"],
  settings: ThrowSettings | undefined,
  t: number | null,
  origin: THREE.Vector3,
  aim: number,
) {
  const forward = new THREE.Vector3(Math.sin(aim), 0, -Math.cos(aim));
  const right = new THREE.Vector3(Math.cos(aim), 0, Math.sin(aim));
  const lie = origin.clone().addScaledVector(right, 0.45);
  const point = (x: number, f: number, y: number) =>
    lie.clone().addScaledVector(right, x).addScaledVector(forward, f).setY(y);

  const stance = settings?.puttingStance ?? "stagger";
  const spin = settings?.puttingRelease === "spin";
  const turbo = stance === "turbo";
  const straddle = stance === "straddle";
  const width = model.arms[1].position.x / 0.27;

  const time = t ?? 0;
  const load = t === null ? 0 : smooth(time / 0.65) * (1 - smooth((time - 0.72) / 0.28));
  const release = t === null ? 0 : smooth((time - 0.72) / 0.28);
  const recover = t === null ? 0 : smooth((time - 1.38) / 0.17);

  const baseYaw = straddle ? 0 : spin ? 0.85 : turbo ? 0.1 : 0.55;
  const loadedYaw = baseYaw + (spin ? 0.55 : turbo ? 0 : 0.12);
  const releasedYaw = straddle ? 0 : 0.05;
  let yaw = mix(mix(baseYaw, loadedYaw, load), releasedYaw, release);
  yaw = mix(yaw, baseYaw, recover);

  const bodyX = straddle ? 0 : -0.05;
  const bodyF = -0.08;
  const crouch = straddle ? 0.16 : turbo ? 0.10 : 0.06;
  const lean = (straddle ? -0.20 : -0.10) - load * (turbo ? 0.12 : 0.08) + release * 0.04;

  model.group.position.copy(lie);
  model.group.rotation.set(0, -aim, 0);
  model.body.position.set(bodyX, -crouch - load * 0.06 + release * crouch * 0.45 * (1 - recover), -bodyF - release * 0.06 * (1 - recover));
  model.body.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  model.torso.rotation.set(lean, 0, 0, "YXZ");
  model.head.rotation.set(-lean * 0.5, -yaw * 0.9, 0);
  model.group.updateMatrixWorld(true);

  // Hand offsets from the right shoulder: right, up, forward.
  type V = [number, number, number];
  let start: V, loaded: V, end: V;
  if (turbo) {
    start = [-0.38, -0.22, 0.30];
    loaded = spin ? [-0.48, -0.32, -0.05] : [-0.30, -0.38, 0.08];
    end = spin ? [0.12, 0.12, 0.46] : [-0.08, 0.16, 0.46];
  } else if (spin) {
    start = [-0.48, -0.02, 0.22];
    loaded = [-0.46, -0.12, -0.22];
    end = [0.08, 0.02, 0.48];
  } else {
    start = [-0.30, 0.02, 0.34];
    loaded = [-0.25, -0.08, 0.16];
    end = [-0.18, 0.08, 0.53];
  }

  const handOffset = start.map((v, i) => {
    const value = mix(mix(v, loaded[i], load), end[i], release);
    return mix(value, v, recover);
  }) as V;
  if (spin && t !== null) {
    // Sweep the disc outward across the body during a spin putt.
    handOffset[0] += Math.sin(Math.PI * release) * 0.20 * (1 - recover);
  }
  handOffset[1] += Math.sin((settings?.launch ?? 0) * Math.PI / 180) * 0.15 * release * (1 - recover);

  const shoulder = model.arms[1].getWorldPosition(new THREE.Vector3());
  const hand = shoulder.clone()
    .addScaledVector(right, handOffset[0])
    .addScaledVector(forward, handOffset[2]);
  hand.y += handOffset[1];

  const leftShoulder = model.arms[0].getWorldPosition(new THREE.Vector3());
  let leftHand: THREE.Vector3;
  if (!spin && !turbo) {
    // Both hands support the disc before a push putt.
    const support = hand.clone().addScaledVector(right, -0.30).addScaledVector(forward, 0.05);
    support.y -= 0.04;
    const follow = leftShoulder.clone().addScaledVector(right, -0.18).addScaledVector(forward, 0.12);
    follow.y -= 0.40;
    leftHand = support.lerp(follow, release * (1 - recover));
    const arm = leftHand.clone().sub(leftShoulder);
    if (arm.length() > 0.55) leftHand.copy(leftShoulder).addScaledVector(arm.normalize(), 0.55);
  } else {
    leftHand = leftShoulder.clone()
      .addScaledVector(right, straddle ? -0.30 : -0.20)
      .addScaledVector(forward, spin ? 0.28 : 0.12);
    leftHand.y -= straddle ? 0.30 : 0.36;
  }

  const feet: [THREE.Vector3, THREE.Vector3] = straddle
    ? [
        point(bodyX - 0.36 * width, bodyF, 0.08),
        point(bodyX + 0.36 * width, bodyF, 0.08),
      ]
    : [
        // Right-handed stagger: throwing-side foot forward, left foot back.
        point(bodyX - 0.15 * width, bodyF - 0.23, 0.08),
        point(bodyX + 0.15 * width, bodyF + 0.23, 0.08),
      ];

  for (let i = 0; i < 2; i++) {
    const hip = model.legs[i].getWorldPosition(new THREE.Vector3());
    const horizontal = Math.hypot(hip.x - feet[i].x, hip.z - feet[i].z);
    const vertical = Math.sqrt(Math.max(0.04, (0.79 * model.height) ** 2 - horizontal * horizontal));
    const excess = hip.y - feet[i].y - vertical;
    if (excess > 0) {
      model.body.position.y -= excess;
      hand.y -= excess;
      leftHand.y -= excess;
      model.group.updateMatrixWorld(true);
    }
  }

  const footYaw = straddle ? 0 : 0.55;
  const actualHand = holdOut(hand, {
    feet,
    footYaw: straddle ? [0.12, -0.12] : [footYaw, footYaw],
    leftHand,
    leftLift: 0,
  });

  const initial = spin ? -1.35 : turbo ? -0.35 : -0.75;
  const angle = mix(mix(initial, initial - (spin ? 0.25 : 0), load), 0, release);
  const finalAngle = mix(angle, initial, recover);
  const grip = right.clone().multiplyScalar(Math.sin(finalAngle)).addScaledVector(forward, Math.cos(finalAngle)).normalize();
  return { hand: actualHand, grip };
}
