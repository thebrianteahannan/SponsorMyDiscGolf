import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { ThrowSettings } from "@/lib/game/physics";

type V3 = [number, number, number];
type Pose = {
  t: number;
  yaw: number;
  lean: number;
  right: V3;
  left: V3;
  grip: V3;
  elbow?: V3;
};
type FootStep = { t: number; forward: number; side: number };
export type ThrowMode = "drive" | "approach" | "putt" | "jump" | "step";

const DOWN = new THREE.Vector3(0, -1, 0);
const clamp = THREE.MathUtils.clamp;
const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// Hand positions are relative to the hips in the torso's own coordinates.
// The character faces -Z; +X is the character's right.
// Right-handed backhand: reach back, pull the disc close across the chest,
// and let the rotation of the whole body carry the arm through the release.
const BACKHAND: Pose[] = [
  { t: 0, yaw: 0, lean: 0, right: [0.33, 0, 0], left: [-0.33, 0, 0], grip: [0, 0, -1] },
  { t: 0.18, yaw: -0.65, lean: 0, right: [0.05, 0.40, -0.30], left: [-0.15, 0.40, -0.32], grip: [-0.8, 0, -0.6], elbow: [0.8, -0.4, -0.3] },
  { t: 0.40, yaw: -1.40, lean: 0, right: [0.48, 0.42, -0.34], left: [-0.48, 0.40, -0.28], grip: [-0.65, 0, -0.76], elbow: [0.8, -0.3, 0.1] },
  { t: 0.60, yaw: -1.75, lean: 0, right: [0.76, 0.43, -0.25], left: [-0.65, 0.43, -0.25], grip: [-0.35, 0, -0.94], elbow: [0.7, -0.3, 0.2] },
  { t: 0.70, yaw: -1.80, lean: 0, right: [0.76, 0.43, -0.25], left: [-0.68, 0.43, -0.25], grip: [-0.35, 0, -0.94], elbow: [0.7, -0.3, 0.2] },
  { t: 0.78, yaw: -1.65, lean: 0, right: [0.43, 0.42, -0.29], left: [-0.62, 0.40, -0.22], grip: [-0.75, 0, -0.66], elbow: [0.8, -0.2, -0.5] },
  { t: 0.85, yaw: -1.35, lean: 0, right: [0.08, 0.42, -0.25], left: [-0.52, 0.38, -0.15], grip: [-1, 0, -0.25], elbow: [0.65, -0.15, -0.8] },
  { t: 0.91, yaw: -0.80, lean: 0, right: [-0.08, 0.43, -0.28], left: [-0.45, 0.35, -0.05], grip: [-1, 0, -0.35], elbow: [0.45, -0.15, -0.9] },
  { t: 0.96, yaw: -0.15, lean: 0, right: [-0.12, 0.44, -0.39], left: [-0.43, 0.33, 0.05], grip: [-0.85, 0, -0.53], elbow: [0.3, -0.2, -0.9] },
  { t: 1, yaw: 0.65, lean: 0, right: [-0.08, 0.46, -0.46], left: [-0.45, 0.32, 0.12], grip: [-0.65, 0, -0.76], elbow: [0.2, -0.2, -0.9] },
  { t: 1.10, yaw: 1.65, lean: 0, right: [-0.10, 0.49, -0.46], left: [-0.48, 0.34, 0.12], grip: [-0.65, 0, -0.76], elbow: [0.2, -0.2, -0.9] },
  { t: 1.22, yaw: 2.35, lean: 0, right: [-0.05, 0.48, -0.45], left: [-0.48, 0.34, 0.12], grip: [-0.65, 0, -0.76], elbow: [0.2, -0.2, -0.9] },
  { t: 1.35, yaw: 2.35, lean: 0, right: [0.00, 0.42, -0.42], left: [-0.45, 0.30, 0.10], grip: [-0.65, 0, -0.76], elbow: [0.2, -0.2, -0.9] },
  { t: 1.55, yaw: 0, lean: 0, right: [0.33, 0, 0], left: [-0.33, 0, 0], grip: [0, 0, -1] },
];

const FOREHAND: Pose[] = [
  { t: 0, yaw: 0, lean: 0, right: [0.33, 0, 0], left: [-0.33, 0, 0], grip: [0, 0, -1] },
  { t: 0.18, yaw: -0.12, lean: -0.08, right: [0.40, 0.20, -0.22], left: [-0.30, 0.22, -0.20], grip: [0, 0, -1] },
  { t: 0.55, yaw: -0.25, lean: -0.10, right: [0.43, 0.22, -0.12], left: [-0.32, 0.30, -0.30], grip: [0.1, 0, -1] },
  { t: 0.82, yaw: -0.48, lean: -0.12, right: [0.43, 0.20, 0.25], left: [-0.30, 0.48, -0.45], grip: [0.8, 0, -0.4] },
  { t: 0.92, yaw: -0.25, lean: -0.16, right: [0.76, 0.32, -0.02], left: [-0.40, 0.40, -0.32], grip: [0.7, 0, -0.7] },
  { t: 1, yaw: 0.08, lean: -0.18, right: [0.38, 0.42, -0.53], left: [-0.55, 0.30, 0.02], grip: [0, 0, -1] },
  { t: 1.14, yaw: 0.48, lean: -0.12, right: [-0.08, 0.62, -0.48], left: [-0.48, 0.20, 0.15], grip: [-0.6, 0, -0.8] },
  { t: 1.28, yaw: 0.52, lean: -0.06, right: [-0.12, 0.55, -0.40], left: [-0.40, 0.12, 0.10], grip: [-0.6, 0, -0.8] },
  { t: 1.55, yaw: 0, lean: 0, right: [0.33, 0, 0], left: [-0.33, 0, 0], grip: [0, 0, -1] },
];

// A standing push putt: aim, load the disc near the chest, push straight toward
// the basket, and hold the reaching follow-through.
const PUTT: Pose[] = [
  { t: 0, yaw: 0, lean: 0, right: [0.33, 0, 0], left: [-0.33, 0, 0], grip: [0, 0, -1] },
  { t: 0.22, yaw: 0, lean: -0.12, right: [0.18, 0.43, -0.28], left: [-0.13, 0.40, -0.40], grip: [-0.65, 0, -0.76] },
  { t: 0.40, yaw: 0, lean: -0.14, right: [0.17, 0.48, -0.40], left: [-0.14, 0.45, -0.49], grip: [-0.65, 0, -0.76] },
  { t: 0.62, yaw: -0.08, lean: -0.20, right: [0.17, 0.43, -0.20], left: [-0.14, 0.40, -0.32], grip: [-0.65, 0, -0.76] },
  { t: 0.72, yaw: -0.08, lean: -0.20, right: [0.17, 0.43, -0.20], left: [-0.14, 0.40, -0.32], grip: [-0.65, 0, -0.76] },
  { t: 0.88, yaw: -0.03, lean: -0.15, right: [0.12, 0.53, -0.36], left: [-0.16, 0.47, -0.40], grip: [-0.35, 0, -0.94] },
  { t: 1, yaw: 0, lean: -0.10, right: [0.06, 0.64, -0.49], left: [-0.32, 0.40, -0.28], grip: [0, 0, -1] },
  { t: 1.14, yaw: 0.03, lean: -0.08, right: [0.06, 0.64, -0.54], left: [-0.43, 0.32, -0.15], grip: [0, 0, -1] },
  { t: 1.38, yaw: 0.03, lean: -0.08, right: [0.06, 0.64, -0.54], left: [-0.42, 0.30, -0.15], grip: [0, 0, -1] },
  { t: 1.55, yaw: 0, lean: 0, right: [0.33, 0, 0], left: [-0.33, 0, 0], grip: [0, 0, -1] },
];

export function diagonalRun(settings: ThrowSettings | undefined, mode: ThrowMode) {
  if (mode === "putt" || mode === "jump" || mode === "step" || !settings || settings.style !== "backhand" || settings.hyzer === 0) return 0;
  // Right-handed backhand: hyzer starts on the left; anhyzer starts on the right.
  return settings.hyzer < 0 ? -1 : 1;
}

export const DIAGONAL_SIDE = 0.43;

export function throwDuration(settings: ThrowSettings | undefined, mode: ThrowMode) {
  if (mode === "putt" || mode === "jump" || mode === "step") return 1.2;
  const base = settings?.style === "forehand" ? 1.4 : 1.7;
  return mode === "approach" ? base * 0.8 : base;
}

function samplePose(poses: Pose[], t: number): Pose {
  let i = 0;
  while (i < poses.length - 2 && t > poses[i + 1].t) i++;
  const a = poses[i];
  const b = poses[i + 1];
  const u = clamp((t - a.t) / (b.t - a.t), 0, 1);
  // Accelerate into the release, then ease through the follow-through.
  const e = poses === BACKHAND && a.t >= 0.70 && b.t <= 1.2
    ? u
    : b.t === 1 ? u * (0.65 + 0.35 * u) : smooth(u);
  return {
    t,
    yaw: mix(a.yaw, b.yaw, e),
    lean: mix(a.lean, b.lean, e),
    right: mix3(a.right, b.right, e),
    left: mix3(a.left, b.left, e),
    grip: mix3(a.grip, b.grip, e),
    elbow: a.elbow || b.elbow
      ? mix3(a.elbow ?? [0.65, -0.65, 0.15], b.elbow ?? [0.65, -0.65, 0.15], e)
      : undefined,
  };
}

function sampleFoot(steps: FootStep[], t: number) {
  let i = 0;
  while (i < steps.length - 2 && t > steps[i + 1].t) i++;
  const a = steps[i];
  const b = steps[i + 1];
  const u = clamp((t - a.t) / Math.max(0.0001, b.t - a.t), 0, 1);
  const moving = Math.abs(a.forward - b.forward) + Math.abs(a.side - b.side) > 0.001;
  const e = smooth(u);
  return {
    forward: mix(a.forward, b.forward, e),
    side: mix(a.side, b.side, e),
    lift: moving ? Math.sin(Math.PI * u) * 0.12 : 0,
  };
}

function solveLimb(upper: THREE.Object3D, lower: THREE.Object3D, targetWorld: THREE.Vector3, poleWorld: THREE.Vector3, l1: number, l2: number) {
  const parent = upper.parent!;
  parent.updateWorldMatrix(true, false);
  const target = parent.worldToLocal(targetWorld.clone());
  const parentRotation = parent.getWorldQuaternion(new THREE.Quaternion());
  const pole = poleWorld.clone().applyQuaternion(parentRotation.invert());
  const dir = target.sub(upper.position);
  let d = dir.length();
  if (d < 0.0001) {
    dir.copy(DOWN);
    d = 0.0001;
  } else {
    dir.divideScalar(d);
  }
  d = clamp(d, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.002);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const bend = pole.addScaledVector(dir, -pole.dot(dir));
  if (bend.lengthSq() < 0.00001) {
    bend.set(0, 0, 1).addScaledVector(dir, -dir.z);
    if (bend.lengthSq() < 0.00001) bend.set(1, 0, 0);
  }
  bend.normalize();
  const joint = dir.clone().multiplyScalar(along).addScaledVector(bend, height);
  upper.quaternion.setFromUnitVectors(DOWN, joint.clone().normalize());
  const end = dir.multiplyScalar(d).sub(joint).normalize();
  end.applyQuaternion(upper.quaternion.clone().invert());
  lower.quaternion.setFromUnitVectors(DOWN, end);
}

export function createThrowRig(model: AvatarModel, shadows: boolean) {
  function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, source: THREE.Mesh, y: number) {
    const m = new THREE.Mesh(geometry, source.material);
    m.position.y = y;
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    parent.add(m);
    return m;
  }

  const arms = model.arms.map((arm) => {
    const original = arm.children[1] as THREE.Mesh;
    const hand = arm.children[2] as THREE.Mesh;
    const upper = new THREE.Group();
    const lower = new THREE.Group();
    lower.position.y = -0.28;
    upper.add(lower);
    arm.add(upper);
    mesh(upper, new THREE.CapsuleGeometry(0.055, 0.20, 6, 12), original, -0.14);
    mesh(lower, new THREE.CapsuleGeometry(0.048, 0.20, 6, 12), original, -0.14);
    const newHand = hand.clone();
    newHand.position.set(0, -0.29, 0);
    lower.add(newHand);
    upper.visible = false;
    return { arm, upper, lower, hand: newHand, original: [original, hand] };
  });

  const legs = model.legs.map((leg) => {
    const inner = leg.children[0] as THREE.Mesh;
    const pants = leg.children[1] as THREE.Mesh;
    const shoe = leg.children[2] as THREE.Mesh;
    const shorts = pants.position.y > -0.3;
    const upper = new THREE.Group();
    const lower = new THREE.Group();
    const foot = new THREE.Group();
    lower.position.y = -0.40;
    foot.position.y = -0.40;
    upper.add(lower);
    lower.add(foot);
    leg.add(upper);
    mesh(upper, new THREE.CapsuleGeometry(0.085, 0.25, 6, 12), inner, -0.20);
    mesh(upper, new THREE.CapsuleGeometry(0.105, shorts ? 0.16 : 0.25, 6, 12), pants, shorts ? -0.15 : -0.20);
    mesh(lower, new THREE.CapsuleGeometry(shorts ? 0.075 : 0.09, 0.25, 6, 12), shorts ? inner : pants, -0.20);
    const newShoe = shoe.clone();
    newShoe.position.set(0, 0, -0.055);
    foot.add(newShoe);
    upper.visible = false;
    return { leg, upper, lower, foot, original: [inner, pants, shoe] };
  });

  function enable(on: boolean) {
    for (const limb of [...arms, ...legs]) {
      limb.upper.visible = on;
      limb.original.forEach((m) => { m.visible = !on; });
    }
    if (!on) {
      model.body.position.x = 0;
      model.body.position.z = 0;
      model.body.quaternion.identity();
      model.head.rotation.set(0, 0, 0);
      model.torso.rotation.set(0, 0, 0, "XYZ");
      for (const leg of legs) leg.leg.quaternion.identity();
    }
  }

  return {
    enable,
    apply(settings: ThrowSettings | undefined, mode: ThrowMode, t: number, origin: THREE.Vector3, aim: number, pathHeading = aim) {
      enable(true);
      model.body.position.set(0, 0, 0);
      model.body.quaternion.identity();
      const movingPutt = mode === "jump" || mode === "step";
      const forehand = settings?.style === "forehand" && !movingPutt;
      const putt = mode === "putt" || movingPutt;
      const poses = putt && !forehand ? PUTT : forehand ? FOREHAND : BACKHAND;
      const pose = samplePose(poses, t);
      const diagonal = diagonalRun(settings, mode);
      const distance = movingPutt ? (mode === "jump" ? 1.1 : 0.65) : putt ? 0 : (forehand ? 1.05 : diagonal ? 1.8 : 1.35) * (mode === "approach" ? 0.65 : 1);
      const forward = new THREE.Vector3(Math.sin(aim), 0, -Math.cos(aim));
      const right = new THREE.Vector3(Math.cos(aim), 0, Math.sin(aim));
      const width = model.arms[1].position.x / 0.27;

      // End the run-up with the releasing hand close to the start of the flight.
      const lateralEnd = putt ? -0.25 : forehand ? -0.38 : -0.12;
      const progress = movingPutt
        ? mode === "jump" ? clamp((t - 0.72) / 0.56, 0, 1) : smooth((t - 0.5) / 0.4)
        : smooth(t / 0.94);
      const travel = distance * progress;
      const lateral = putt ? 0 : mix(0, lateralEnd + 0.45, progress);

      const pathForward = diagonal ? new THREE.Vector3(Math.sin(pathHeading), 0, -Math.cos(pathHeading)) : forward;
      const pathRight = diagonal ? new THREE.Vector3(Math.cos(pathHeading), 0, Math.sin(pathHeading)) : right;
      const pathOrigin = diagonal
        ? origin.clone().addScaledVector(right, 0.45).addScaledVector(pathForward, -distance / 2)
        : origin;
      const diagonalSide = (f: number) => diagonal * DIAGONAL_SIDE * (1 - 2 * clamp(f / distance, 0, 1));

      if (diagonal) {
        model.group.position.copy(pathOrigin)
          .addScaledVector(pathForward, travel)
          .addScaledVector(pathRight, diagonalSide(travel));
      } else {
        model.group.position.copy(origin).addScaledVector(forward, travel).addScaledVector(right, lateral);
      }
      model.group.rotation.set(0, -aim, 0);

      const plant = smooth((t - 0.65) / 0.25) * (1 - smooth((t - 1.25) / 0.3));
      const running = !putt && t > 0 && t < 0.9 ? Math.sin(Math.PI * t / 0.9) : 0;
      model.body.position.y = -0.025 - plant * 0.09 - running * (0.025 + 0.025 * Math.cos(t * Math.PI * 8));
      // Blend the vertical offset in and out.
      const active = smooth(t / 0.12) * (1 - smooth((t - 1.4) / 0.15));
      model.body.position.y *= active;
      if (putt) {
        // Load into bent knees, then rise through the release.
        const load = smooth((t - 0.35) / 0.27) * (1 - smooth((t - 0.72) / 0.28));
        model.body.position.y = -(0.04 * smooth(t / 0.2) + 0.11 * load) * (1 - smooth((t - 1.4) / 0.15));
      }

      const jumpHeight = mode === "jump" && t > 0.72 && t < 1.28
        ? Math.sin(Math.PI * (t - 0.72) / 0.56) * 0.55
        : 0;
      if (mode === "jump") {
        const crouch = smooth((t - 0.35) / 0.3) * (1 - smooth((t - 0.66) / 0.12));
        const landing = t > 1.28 && t < 1.5 ? Math.sin(Math.PI * (t - 1.28) / 0.22) * 0.12 : 0;
        model.body.position.y = jumpHeight - crouch * 0.2 - landing;
      }

      model.torso.rotation.set(pose.lean, pose.yaw, 0, "YXZ");
      model.head.rotation.set(0, clamp(-pose.yaw * 0.65, -1.15, 1.15), 0);

      const backhand = !putt && !forehand;
      const backhandFeet: THREE.Vector3[] = [];
      if (backhand) {
        const hip = 0.12 * width;
        const endSide = lateralEnd + 0.45;
        const point = (f: number, side: number) => {
          const lateralSide = diagonal
            ? diagonalSide(f) + side
            : side + endSide * clamp(f / distance, 0, 1);
          return pathOrigin.clone().addScaledVector(pathForward, f).addScaledVector(pathRight, lateralSide);
        };
        // The right foot takes the first step and plants ahead of the left foot.
        const rightRun: FootStep[] = [
          { t: 0, forward: 0, side: hip },
          { t: 0.20, forward: distance * 0.32, side: hip },
          { t: 0.32, forward: distance * 0.32, side: hip },
          { t: 0.47, forward: distance * 0.68, side: hip },
          { t: 0.54, forward: distance * 0.68, side: hip },
          { t: 0.70, forward: distance - 0.05, side: hip },
          { t: 1.55, forward: distance - 0.05, side: hip },
        ];
        const leftRun: FootStep[] = [
          { t: 0, forward: 0, side: -hip },
          { t: 0.18, forward: 0, side: -hip },
          { t: 0.34, forward: distance * 0.32, side: -hip },
          { t: 0.43, forward: distance * 0.32, side: -hip },
          { t: 0.58, forward: distance * 0.65, side: -hip },
          { t: 0.60, forward: distance * 0.65, side: -hip },
          { t: 0.72, forward: distance - 0.25, side: -hip },
          { t: 1.55, forward: distance - 0.25, side: -hip },
        ];
        for (const steps of [leftRun, rightRun]) {
          const step = sampleFoot(steps, t);
          backhandFeet.push(point(step.forward, step.side).setY(0.08 + step.lift));
        }

        // Rotate the hips and torso together around the planted right leg.
        // The axis tilts by the selected hyzer or anhyzer angle.
        const pivotWeight = smooth((t - 0.52) / 0.18);
        const tiltWeight = smooth((t - 0.30) / 0.38) * (1 - smooth((t - 1.35) / 0.20));
        const tilt = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 0, 1),
          -(settings?.hyzer ?? 0) * Math.PI / 180 * tiltWeight,
        );
        const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), pose.yaw);
        const rotation = tilt.multiply(yaw);
        model.group.updateMatrixWorld(true);
        const pivot = model.group.worldToLocal(backhandFeet[1].clone());
        pivot.y = 0.08;
        const crouch = 0.06 * smooth(t / 0.2) * (1 - smooth((t - 1.35) / 0.2));
        const anchor = new THREE.Vector3(hip, 0.08 + crouch, 0).applyQuaternion(rotation);
        const pivoted = pivot.clone().sub(anchor);

        model.body.position.lerp(pivoted, pivotWeight);
        model.body.quaternion.slerp(rotation, pivotWeight);
        model.torso.quaternion.copy(model.body.quaternion.clone().invert().multiply(rotation));
        model.group.updateMatrixWorld(true);

        // The trailing left foot swings around the planted right leg.
        if (t > 0.84) {
          const swing = smooth((t - 0.84) / 0.40);
          const offset = new THREE.Vector3(-0.38 * width, 0, 0.10)
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), t > 1.35 ? 2.35 : pose.yaw);
          const target = model.group.localToWorld(new THREE.Vector3(pivot.x + offset.x, 0.08, pivot.z + offset.z));
          backhandFeet[0].lerp(target, swing);
          backhandFeet[0].y = 0.08 + Math.sin(Math.PI * swing) * 0.13;
        }
      }
      model.group.updateMatrixWorld(true);

      const launch = (settings?.launch ?? 0) * Math.PI / 180;
      const releaseWeight = smooth((t - 0.8) / 0.2) * (1 - smooth((t - 1.1) / 0.3));

      arms.forEach((limb, i) => {
        const side = i === 0 ? -1 : 1;
        const p = i === 0 ? pose.left : pose.right;
        const target = new THREE.Vector3(p[0] * (Math.abs(p[0]) > 0.25 ? Math.min(width, 1.1) : 1), p[1], p[2]);
        if (i === 1) target.y += Math.sin(launch) * 0.22 * releaseWeight;
        model.torso.localToWorld(target);

        // Elbows bend outward and downward; the forehand keeps the throwing elbow out.
        let pole: THREE.Vector3;
        if (putt && !forehand) pole = new THREE.Vector3(side * 0.3, -1, 0.15);
        else if (i === 1 && forehand) pole = new THREE.Vector3(1, -0.25, 0.25);
        else if (i === 1) pole = new THREE.Vector3(...(pose.elbow ?? [0.65, -0.65, 0.15]));
        else pole = new THREE.Vector3(side * 0.65, -0.65, 0.15);
        pole.applyQuaternion(model.torso.getWorldQuaternion(new THREE.Quaternion()));
        solveLimb(limb.arm, limb.lower, target, pole, 0.28, 0.29);
      });

      let leftSteps: FootStep[];
      let rightSteps: FootStep[];
      const endSide = lateralEnd + 0.45;
      if (mode === "jump") {
        leftSteps = [
          { t: 0, forward: 0, side: -0.12 },
          { t: 0.72, forward: 0, side: -0.12 },
          { t: 1.28, forward: distance + 0.1, side: -0.16 },
          { t: 1.55, forward: distance + 0.1, side: -0.16 },
        ];
        rightSteps = [
          { t: 0, forward: 0, side: 0.12 },
          { t: 0.72, forward: 0, side: 0.12 },
          { t: 1.28, forward: distance - 0.1, side: 0.16 },
          { t: 1.55, forward: distance - 0.1, side: 0.16 },
        ];
      } else if (mode === "step") {
        leftSteps = [
          { t: 0, forward: 0, side: -0.12 },
          { t: 0.5, forward: 0, side: -0.12 },
          { t: 0.88, forward: distance + 0.22, side: -0.16 },
          { t: 1.55, forward: distance + 0.22, side: -0.16 },
        ];
        rightSteps = [
          { t: 0, forward: 0, side: 0.12 },
          { t: 1.05, forward: 0, side: 0.12 },
          { t: 1.35, forward: distance - 0.08, side: 0.14 },
          { t: 1.55, forward: distance - 0.08, side: 0.14 },
        ];
      } else if (putt) {
        // Set a staggered stance and keep both feet planted through the putt.
        leftSteps = [{ t: 0, forward: 0, side: -0.12 }, { t: 0.22, forward: 0.16, side: -0.19 }, { t: 1.55, forward: 0.16, side: -0.19 }];
        rightSteps = [{ t: 0, forward: 0, side: 0.12 }, { t: 0.08, forward: 0, side: 0.12 }, { t: 0.28, forward: -0.12, side: 0.19 }, { t: 1.55, forward: -0.12, side: 0.19 }];
      } else if (forehand) {
        leftSteps = [
          { t: 0, forward: 0, side: -0.12 },
          { t: 0.12, forward: 0, side: -0.12 },
          { t: 0.38, forward: distance * 0.38, side: -0.12 },
          { t: 0.62, forward: distance * 0.38, side: -0.12 },
          { t: 0.88, forward: distance + 0.24, side: endSide - 0.16 },
          { t: 1.55, forward: distance + 0.24, side: endSide - 0.16 },
        ];
        rightSteps = [
          { t: 0, forward: 0, side: 0.12 },
          { t: 0.36, forward: 0, side: 0.12 },
          { t: 0.62, forward: distance * 0.65, side: endSide * 0.6 + 0.14 },
          { t: 0.88, forward: distance * 0.65, side: endSide * 0.6 + 0.14 },
          { t: 1.22, forward: distance + 0.02, side: endSide + 0.15 },
          { t: 1.55, forward: distance + 0.02, side: endSide + 0.15 },
        ];
      } else {
        leftSteps = [{ t: 0, forward: 0, side: 0 }, { t: 1.55, forward: 0, side: 0 }];
        rightSteps = leftSteps;
      }

      legs.forEach((limb, i) => {
        const step = sampleFoot(i === 0 ? leftSteps : rightSteps, t);
        if (mode === "jump") {
          step.forward = distance * progress + (i === 0 ? 0.1 : -0.1) * progress;
          step.lift = jumpHeight;
        }
        const side = diagonal
          ? diagonalSide(step.forward) + step.side * width - endSide * clamp(step.forward / distance, 0, 1)
          : step.side * width;
        const target = pathOrigin.clone()
          .addScaledVector(pathForward, step.forward)
          .addScaledVector(pathRight, side)
          .add(new THREE.Vector3(0, 0.08 + step.lift, 0));
        if (backhand) target.copy(backhandFeet[i]);
        const pole = new THREE.Vector3(i === 0 ? -0.15 : 0.15, 0, -1)
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), pose.yaw * (backhand ? 1 : 0.55));
        pole.applyQuaternion(model.group.getWorldQuaternion(new THREE.Quaternion()));
        solveLimb(limb.leg, limb.lower, target, pole, 0.40, 0.40);

        // Keep shoes level while allowing the rear foot to pivot.
        limb.foot.updateWorldMatrix(true, false);
        const footWorld = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          -aim + pose.yaw * (backhand ? (i === 1 ? 0.65 : 1) : (i === 1 ? 0.65 : 0.35)),
        );
        const parentWorld = limb.lower.getWorldQuaternion(new THREE.Quaternion());
        limb.foot.quaternion.copy(parentWorld.invert().multiply(footWorld));
      });

      model.group.updateMatrixWorld(true);
      const hand = arms[1].hand.getWorldPosition(new THREE.Vector3());
      const grip = new THREE.Vector3(...pose.grip).normalize();
      grip.applyQuaternion(model.torso.getWorldQuaternion(new THREE.Quaternion()));
      if (backhand) {
        // Keep the disc in front of the chest, leading the hand across the body.
        grip.normalize();
        const release = forward.clone().applyQuaternion(
          new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), -aim),
            -(settings?.hyzer ?? 0) * Math.PI / 180,
          ),
        );
        grip.lerp(release, smooth((t - 0.94) / 0.06) * (1 - smooth((t - 1.1) / 0.3))).normalize();
        return { hand, grip };
      }
      grip.y = 0;
      if (grip.lengthSq() < 0.0001) grip.copy(forward);
      grip.normalize();
      grip.lerp(forward, releaseWeight).normalize();
      return { hand, grip };
    },
  };
}
