import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { ThrowSettings } from "@/lib/game/physics";
import type { ThrowMode, ThrowPose } from "./throwAnimation";

const clamp = THREE.MathUtils.clamp;
const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const UP = new THREE.Vector3(0, 1, 0);

// Right-handed backhand: turn left so the right shoulder faces the target.
// The right arm reaches back across the chest, pulls through the power pocket,
// and extends toward the target as the body rotates clockwise.
export const BACKHAND: ThrowPose[] = [
  { t: 0, yaw: 0, lean: 0, right: [0.33, 0, 0], left: [-0.33, 0, 0], grip: [0, 0, -1] },
  { t: 0.18, yaw: 0.65, lean: 0, right: [0.08, 0.40, -0.32], left: [-0.12, 0.38, -0.38], grip: [-0.65, 0, -0.76], elbow: [0.5, -0.5, -0.7] },
  { t: 0.38, yaw: 1.40, lean: 0, right: [-0.10, 0.45, -0.27], left: [-0.43, 0.32, -0.30], grip: [-0.85, 0, -0.53], elbow: [0.3, -0.4, -0.85] },
  { t: 0.55, yaw: 1.80, lean: 0, right: [-0.23, 0.48, -0.20], left: [-0.43, 0.20, -0.18], grip: [-0.90, 0, -0.44], elbow: [0.2, -0.25, -0.95] },
  { t: 0.68, yaw: 1.90, lean: 0, right: [-0.24, 0.48, -0.19], left: [-0.40, 0.15, -0.12], grip: [-0.90, 0, -0.44], elbow: [0.2, -0.2, -0.95] },
  { t: 0.75, yaw: 1.82, lean: 0, right: [-0.12, 0.47, -0.25], left: [-0.38, 0.13, -0.08], grip: [-0.95, 0, -0.31], elbow: [0.65, -0.15, -0.75] },
  { t: 0.81, yaw: 1.68, lean: 0, right: [0.00, 0.47, -0.25], left: [-0.36, 0.12, -0.05], grip: [-0.85, 0, -0.53], elbow: [0.85, -0.1, -0.5] },
  { t: 0.87, yaw: 1.50, lean: 0, right: [0.12, 0.48, -0.25], left: [-0.35, 0.12, 0.00], grip: [-0.35, 0, -0.94], elbow: [0.95, -0.05, -0.3] },
  { t: 0.92, yaw: 1.30, lean: 0, right: [0.27, 0.48, -0.30], left: [-0.35, 0.13, 0.04], grip: [0.25, 0, -0.97], elbow: [1, -0.1, -0.1] },
  { t: 0.96, yaw: 1.08, lean: 0, right: [0.43, 0.48, -0.34], left: [-0.37, 0.16, 0.08], grip: [0.60, 0, -0.80], elbow: [0.9, -0.2, 0.1] },
  { t: 1, yaw: 0.88, lean: 0, right: [0.62, 0.48, -0.40], left: [-0.40, 0.20, 0.10], grip: [0.77, 0, -0.64], elbow: [0.8, -0.3, 0.3] },
  { t: 1.06, yaw: 0.20, lean: 0, right: [0.74, 0.50, -0.28], left: [-0.42, 0.23, 0.08], grip: [0.9, 0, -0.44], elbow: [0.7, -0.4, 0.4] },
  { t: 1.14, yaw: -0.65, lean: 0, right: [0.77, 0.51, -0.18], left: [-0.40, 0.24, 0.00], grip: [1, 0, -0.2], elbow: [0.5, -0.5, 0.5] },
  { t: 1.25, yaw: -1.45, lean: 0, right: [0.76, 0.48, -0.12], left: [-0.35, 0.20, -0.10], grip: [1, 0, -0.2], elbow: [0.5, -0.6, 0.5] },
  { t: 1.35, yaw: -1.65, lean: 0, right: [0.70, 0.43, -0.12], left: [-0.33, 0.12, -0.10], grip: [1, 0, -0.2], elbow: [0.5, -0.6, 0.5] },
  { t: 1.55, yaw: -1.65, lean: 0, right: [0.55, 0.20, -0.15], left: [-0.33, 0.03, -0.05], grip: [1, 0, -0.2], elbow: [0.5, -0.8, 0.4] },
];

// The hips begin opening before the shoulders, creating separation at the plant.
const HIPS: [number, number][] = [
  [0, 0], [0.18, 0.65], [0.38, 1.40], [0.55, 1.70], [0.68, 1.80],
  [0.75, 1.50], [0.81, 1.25], [0.87, 1.05], [0.92, 0.85], [0.96, 0.65],
  [1, 0.45], [1.06, -0.15], [1.14, -0.85], [1.25, -1.45], [1.35, -1.65], [1.55, -1.65],
];

export function curve(keys: [number, number][], t: number) {
  if (t <= keys[0][0]) return keys[0][1];
  if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1][1];
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i];
  const [t1, b] = keys[i + 1];
  const h = t1 - t0;
  const u = (t - t0) / h;
  const tangent = (j: number) => {
    if (j === 0 || j === keys.length - 1) return 0;
    const before = (keys[j][1] - keys[j - 1][1]) / (keys[j][0] - keys[j - 1][0]);
    const after = (keys[j + 1][1] - keys[j][1]) / (keys[j + 1][0] - keys[j][0]);
    if (before * after <= 0) return 0;
    return 2 * before * after / (before + after);
  };
  return (2 * u ** 3 - 3 * u ** 2 + 1) * a
    + (u ** 3 - 2 * u ** 2 + u) * h * tangent(i)
    + (-2 * u ** 3 + 3 * u ** 2) * b
    + (u ** 3 - u ** 2) * h * tangent(i + 1);
}

type Step = { t: number; f: number; s: number };

function footAt(steps: Step[], t: number) {
  let i = 0;
  while (i < steps.length - 2 && t > steps[i + 1].t) i++;
  const a = steps[i];
  const b = steps[i + 1];
  const u = clamp((t - a.t) / (b.t - a.t), 0, 1);
  const moving = Math.abs(a.f - b.f) + Math.abs(a.s - b.s) > 0.001;
  const e = smooth(u);
  return {
    f: mix(a.f, b.f, e),
    s: mix(a.s, b.s, e),
    lift: moving ? Math.sin(Math.PI * u) * 0.09 : 0,
  };
}

export function applyBackhandBody(
  model: AvatarModel,
  settings: ThrowSettings | undefined,
  mode: ThrowMode,
  t: number,
  pose: ThrowPose,
  pathOrigin: THREE.Vector3,
  pathForward: THREE.Vector3,
  pathRight: THREE.Vector3,
  distance: number,
  diagonal: number,
  diagonalSide: (f: number) => number,
) {
  const width = model.arms[1].position.x / 0.27;
  const hip = 0.12 * width;
  const plant = distance - 0.05;
  const rear = plant - Math.min(0.48, distance * 0.4);
  const endSide = diagonal ? 0 : 0.33;
  const point = (f: number, s: number) => pathOrigin.clone()
    .addScaledVector(pathForward, f)
    .addScaledVector(pathRight, s + (diagonal
      ? diagonalSide(f)
      : endSide * clamp(f / distance, 0, 1)));

  // Walk-up, then the left foot crosses behind the right foot before the right foot plants.
  const approach = mode === "approach";
  const rightSteps: Step[] = approach
    ? [
      { t: 0, f: 0, s: hip },
      { t: 0.26, f: plant * 0.48, s: 0 },
      { t: 0.51, f: plant * 0.48, s: 0 },
      { t: 0.68, f: plant, s: -0.10 * width },
      { t: 1.55, f: plant, s: -0.10 * width },
    ]
    : [
      { t: 0, f: 0, s: hip },
      { t: 0.16, f: plant * 0.33, s: 0.04 },
      { t: 0.28, f: plant * 0.33, s: 0.04 },
      { t: 0.42, f: plant * 0.66, s: 0 },
      { t: 0.53, f: plant * 0.66, s: 0 },
      { t: 0.68, f: plant, s: -0.10 * width },
      { t: 1.55, f: plant, s: -0.10 * width },
    ];
  const leftSteps: Step[] = approach
    ? [
      { t: 0, f: 0, s: -hip },
      { t: 0.25, f: 0, s: -hip },
      { t: 0.52, f: rear, s: 0.12 * width },
      { t: 1.55, f: rear, s: 0.12 * width },
    ]
    : [
      { t: 0, f: 0, s: -hip },
      { t: 0.14, f: 0, s: -hip },
      { t: 0.29, f: rear * 0.48, s: -0.04 },
      { t: 0.40, f: rear * 0.48, s: -0.04 },
      { t: 0.55, f: rear, s: 0.12 * width },
      { t: 1.55, f: rear, s: 0.12 * width },
    ];

  const left = footAt(leftSteps, t);
  const right = footAt(rightSteps, t);
  const crossStart = approach ? 0.25 : 0.40;
  const crossEnd = approach ? 0.52 : 0.55;
  if (t > crossStart && t < crossEnd) {
    // The player's back faces the right side of the fairway during the sideways run-up.
    left.s += Math.sin(Math.PI * (t - crossStart) / (crossEnd - crossStart)) * 0.20;
  }
  const feet = [
    point(left.f, left.s).setY(0.08 + left.lift),
    point(right.f, right.s).setY(0.08 + right.lift),
  ];

  const hipYaw = curve(HIPS, t);
  const tiltWeight = smooth((t - 0.30) / 0.38) * (1 - smooth((t - 1.02) / 0.28));
  // For a hyzer, bend forward at the waist; for an anhyzer, lean backward.
  const tilt = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    -(settings?.hyzer ?? 0) * Math.PI / 180 * tiltWeight,
  );
  const hips = new THREE.Quaternion().setFromAxisAngle(UP, hipYaw);
  const shoulders = tilt.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, pose.yaw));

  // Load the back leg, then transfer weight onto the planted right leg.
  const load = rear + (plant - rear) * 0.38;
  const bodyF = curve([
    [0, 0],
    [0.16, plant * 0.12],
    [0.30, plant * 0.30],
    [0.43, plant * 0.48],
    [0.55, Math.max(plant * 0.60, load - 0.12)],
    [0.68, load],
    [0.82, mix(load, plant, 0.40)],
    [1, plant - 0.08],
    [1.55, plant - 0.08],
  ], t);
  const bodyS = curve([
    [0, 0],
    [0.40, 0],
    [0.68, 0.06],
    [1, -0.08 * width],
    [1.55, -0.08 * width],
  ], t);

  model.group.updateMatrixWorld(true);
  const center = model.group.worldToLocal(point(bodyF, bodyS));
  const pivot = model.group.worldToLocal(feet[1].clone());
  const active = smooth(t / 0.12);
  const crouch = (0.06 + 0.05 * smooth((t - 0.5) / 0.18) * (1 - smooth((t - 0.85) / 0.3))) * active;

  // After release, the hips and trailing leg rotate around the right plant leg.
  const pivotWeight = smooth((t - 0.90) / 0.22);
  const followYaw = Math.min(hipYaw, 1.55);
  const pivotOffset = new THREE.Vector3(hip, 0, 0)
    .applyAxisAngle(UP, t > 1.35 ? -1.65 : followYaw);
  const pivoted = new THREE.Vector3(pivot.x - pivotOffset.x, 0, pivot.z - pivotOffset.z);
  model.body.position.set(center.x, -crouch, center.z);
  model.body.position.x = mix(center.x, pivoted.x, pivotWeight);
  model.body.position.z = mix(center.z, pivoted.z, pivotWeight);
  model.body.quaternion.copy(hips);
  model.torso.quaternion.copy(hips.clone().invert().multiply(shoulders));

  if (t > 0.96) {
    const swing = smooth((t - 0.96) / 0.34);
    const initial = point(rear, 0.12 * width);
    const localInitial = model.group.worldToLocal(initial);
    const offset = localInitial.sub(new THREE.Vector3(pivot.x, localInitial.y, pivot.z));
    offset.y = 0;
    // Swing the trailing foot around the plant foot and set it down beside it.
    const angle = -1.65 * swing;
    offset.applyAxisAngle(UP, angle);
    const landing = new THREE.Vector3(-hip, 0, 0).applyAxisAngle(UP, hipYaw)
      .add(new THREE.Vector3(model.body.position.x - pivot.x, 0, model.body.position.z - pivot.z));
    offset.lerp(landing, swing * swing);
    const target = model.group.localToWorld(new THREE.Vector3(pivot.x + offset.x, 0.08, pivot.z + offset.z));
    feet[0].copy(target);
    feet[0].y = 0.08 + Math.sin(Math.PI * swing) * 0.15;
  }

  // Look toward the target, with a small turn toward the disc during the reach back.
  const look = t < 0.68
    ? -pose.yaw * 0.60
    : -pose.yaw * mix(0.60, 0.85, smooth((t - 0.68) / 0.32));
  model.head.rotation.set(0, clamp(look, -1.25, 1.25), 0);
  model.group.updateMatrixWorld(true);

  const plantYaw = t < 0.90 ? Math.min(hipYaw, Math.PI / 2) : hipYaw;
  return { feet, hipYaw, footYaw: [hipYaw, plantYaw] };
}
