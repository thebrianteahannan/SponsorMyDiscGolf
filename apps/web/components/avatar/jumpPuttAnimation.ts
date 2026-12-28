import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { ThrowSettings } from "@/lib/game/physics";
import type { createThrowRig } from "./throwAnimation";
import { curve } from "./backhandAnimation";

const clamp = THREE.MathUtils.clamp;
const smooth = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = THREE.MathUtils.lerp;

const TAKEOFF = 0.82;
const LANDING = 1.20;

// Load onto the rear foot, drive forward and upward, release near the top of
// a low forward jump, then land on the front foot and absorb the momentum.
export function applyJumpPutt(
  model: AvatarModel,
  holdOut: ReturnType<typeof createThrowRig>["holdOut"],
  settings: ThrowSettings | undefined,
  time: number | null,
  origin: THREE.Vector3,
  aim: number,
) {
  const t = time ?? 0;
  const forward = new THREE.Vector3(Math.sin(aim), 0, -Math.cos(aim));
  const right = new THREE.Vector3(Math.cos(aim), 0, Math.sin(aim));
  const lie = origin.clone().addScaledVector(right, 0.45);
  const point = (x: number, f: number, y: number) =>
    lie.clone().addScaledVector(right, x).addScaledVector(forward, f).setY(y);
  const width = model.arms[1].position.x / 0.27;
  const stance = settings?.puttingStance ?? "stagger";
  const straddle = stance === "straddle";
  const spin = settings?.puttingRelease === "spin";
  const turbo = stance === "turbo";
  const bodyX = -0.05;

  const flight = clamp((t - TAKEOFF) / (LANDING - TAKEOFF), 0, 1);
  const airborne = t > TAKEOFF && t < LANDING;
  const arc = airborne ? 4 * flight * (1 - flight) : 0;

  // Horizontal momentum carries the body forward through the air.
  let bodyF: number;
  if (t < TAKEOFF) {
    bodyF = curve([[0, -0.08], [0.58, -0.17], [0.66, -0.16], [TAKEOFF, 0.00]], t);
  } else if (t < LANDING) {
    bodyF = mix(0.00, 0.76, flight);
  } else {
    bodyF = curve([[LANDING, 0.76], [1.38, 0.96], [1.55, 1.02]], t);
  }

  let bodyY: number;
  if (t < TAKEOFF) {
    bodyY = curve([[0, -0.035], [0.25, -0.09], [0.58, -0.23], [0.66, -0.23], [TAKEOFF, -0.015]], t);
  } else if (t < LANDING) {
    bodyY = mix(-0.015, -0.09, flight) + arc * 0.25;
  } else {
    bodyY = curve([[LANDING, -0.09], [1.29, -0.21], [1.43, -0.10], [1.55, -0.06]], t);
  }

  const startYaw = straddle ? 0 : 0.65;
  const yaw = curve([
    [0, startYaw],
    [0.25, straddle ? 0 : spin ? 0.85 : 0.40],
    [0.62, straddle ? (spin ? 0.35 : 0) : spin ? 1.05 : 0.35],
    [0.82, straddle ? 0 : spin ? 0.65 : 0.22],
    [1.00, 0.03],
    [1.20, 0],
    [1.55, 0],
  ], t);
  // Negative rotation around X leans the character toward the basket.
  const lean = curve([
    [0, 0], [0.25, -0.12], [0.58, -0.30], [0.68, -0.32],
    [0.82, -0.25], [1.00, -0.20], [1.20, -0.24],
    [1.30, -0.30], [1.55, -0.10],
  ], t);

  model.group.position.copy(lie);
  model.group.rotation.set(0, -aim, 0);
  model.body.position.set(bodyX, bodyY, -bodyF);
  model.body.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  model.torso.rotation.set(lean, 0, 0, "YXZ");
  model.head.rotation.set(-lean * 0.8, -yaw * 0.9, 0);
  model.group.updateMatrixWorld(true);

  const leftStart = straddle ? -0.08 : 0;
  const rightStart = straddle ? -0.08 : -0.12;
  const leftLand = 1.04;
  const rightLand = 0.55;

  let leftF: number, rightF: number;
  let leftY = 0, rightY = 0;
  if (t <= TAKEOFF) {
    leftF = leftStart;
    rightF = rightStart;
    // Rise onto the toes just before leaving the ground.
    const push = smooth((t - 0.75) / (TAKEOFF - 0.75));
    leftY = push * 0.025;
    rightY = push * 0.035;
  } else {
    leftF = mix(leftStart, leftLand, flight);
    leftY = t < LANDING ? arc * 0.23 + (1 - flight) * 0.025 : 0;

    const rightFlight = clamp((t - TAKEOFF) / (1.25 - TAKEOFF), 0, 1);
    rightF = mix(rightStart, rightLand, rightFlight);
    rightY = t < 1.25
      ? Math.sin(Math.PI * rightFlight) * 0.22 + (1 - rightFlight) * 0.035
      : 0;

    // A short recovery step brings the trailing foot forward after landing.
    const recovery = clamp((t - 1.32) / 0.23, 0, 1);
    rightF += smooth(recovery) * 0.27;
    rightY += Math.sin(Math.PI * recovery) * 0.07;
  }

  const spread = mix(straddle ? 0.36 : 0.14, 0.15, smooth(flight));
  const feet: [THREE.Vector3, THREE.Vector3] = [
    point(bodyX - spread * width, leftF, 0.08 + leftY),
    point(bodyX + spread * width, rightF, 0.08 + rightY),
  ];

  // Pendulum angle: zero points down, negative points back, 90° points forward.
  const angle = curve([
    [0, 0],
    [0.25, 35],
    [0.58, spin ? -12 : -22],
    [0.68, spin ? -10 : -20],
    [0.82, 12],
    [0.91, 52],
    [1.00, turbo ? 112 : 102],
    [1.12, turbo ? 122 : 112],
    [1.25, 104],
    [1.40, 82],
    [1.55, 35],
  ], t) * Math.PI / 180;

  const load = smooth(t / 0.58) * (1 - smooth((t - 0.72) / 0.28));
  const settle = smooth(t / 0.25);
  const release = smooth((t - 0.82) / 0.18) * (1 - smooth((t - 1.15) / 0.35));
  const radius = curve([[0, 0.36], [0.25, 0.40], [0.58, 0.49], [0.82, 0.50], [1, 0.55], [1.25, 0.54], [1.55, 0.42]], t);

  let hx = curve([
    [0, -0.50],
    [0.25, -0.32],
    [0.58, spin ? -0.43 : -0.25],
    [0.82, spin ? -0.38 : -0.22],
    [1.00, -0.18],
    [1.25, -0.16],
    [1.55, -0.02],
  ], t);
  let hy = -Math.cos(angle) * radius;
  let hf = Math.sin(angle) * radius;
  if (t < 0.25) {
    hy = mix(0.135, hy, settle);
    hf = mix(0.22, hf, settle);
  }
  if (spin) hf -= 0.16 * load;
  if (turbo) {
    hy -= 0.10 * load;
    hx -= 0.08 * load;
  }
  hy += Math.sin((settings?.launch ?? 0) * Math.PI / 180) * 0.10 * release;

  const shoulder = model.arms[1].getWorldPosition(new THREE.Vector3());
  const hand = shoulder.clone().addScaledVector(right, hx).addScaledVector(forward, hf);
  hand.y += hy;
  const reach = hand.clone().sub(shoulder);
  if (reach.length() > 0.56 * model.height) hand.copy(shoulder).addScaledVector(reach.normalize(), 0.56 * model.height);

  const leftShoulder = model.arms[0].getWorldPosition(new THREE.Vector3());
  const support = hand.clone().addScaledVector(right, -0.25).addScaledVector(forward, 0.03);
  support.y -= 0.04;
  const supportReach = support.clone().sub(leftShoulder);
  if (supportReach.length() > 0.54) support.copy(leftShoulder).addScaledVector(supportReach.normalize(), 0.54);

  // The free arm swings back during the load and out to the side for balance.
  const balance = leftShoulder.clone()
    .addScaledVector(right, -curve([[0, 0.12], [0.6, 0.22], [0.82, 0.30], [1, 0.40], [1.25, 0.43], [1.55, 0.18]], t))
    .addScaledVector(forward, curve([[0, 0.12], [0.6, -0.18], [0.82, -0.12], [1, -0.02], [1.25, 0.10], [1.55, 0.12]], t));
  balance.y -= curve([[0, 0.46], [0.6, 0.42], [1, 0.27], [1.25, 0.25], [1.55, 0.44]], t);
  const separate = spin || turbo ? 1 : smooth((t - 0.38) / 0.30);
  const leftHand = support.lerp(balance, separate);

  // Keep planted feet on the ground when the hips move beyond leg reach.
  if (!airborne) {
    for (let i = 0; i < 2; i++) {
      if (feet[i].y > lie.y + 0.10) continue;
      const hip = model.legs[i].getWorldPosition(new THREE.Vector3());
      const horizontal = Math.hypot(hip.x - feet[i].x, hip.z - feet[i].z);
      const vertical = Math.sqrt(Math.max(0.04, (0.795 * model.height) ** 2 - horizontal * horizontal));
      const excess = hip.y - feet[i].y - vertical;
      if (excess > 0) {
        model.body.position.y -= excess;
        hand.y -= excess;
        leftHand.y -= excess;
        model.group.updateMatrixWorld(true);
      }
    }
  }

  const footYaw = curve([[0, straddle ? 0 : 0.65], [TAKEOFF, straddle ? 0 : 0.65], [LANDING, 0.12], [1.55, 0.08]], t);
  const toeDown = airborne ? arc : 0;
  const actualHand = holdOut(hand, {
    feet,
    footYaw: [footYaw, footYaw],
    leftHand,
    leftLift: 0,
    footPitch: [
      -0.30 * toeDown - 0.25 * smooth((t - 0.74) / 0.08) * (t <= TAKEOFF ? 1 : 0),
      -0.55 * toeDown - 0.35 * smooth((t - 0.74) / 0.08) * (t <= TAKEOFF ? 1 : 0),
    ],
  });

  const gripAngle = curve([
    [0, -Math.PI / 2],
    [0.25, -0.75],
    [0.62, spin ? -1.5 : -0.65],
    [0.85, spin ? -0.8 : -0.35],
    [1, 0],
    [1.55, 0],
  ], t);
  const grip = right.clone().multiplyScalar(Math.sin(gripAngle))
    .addScaledVector(forward, Math.cos(gripAngle)).normalize();
  return { hand: actualHand, grip };
}
