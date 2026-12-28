import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { createThrowRig } from "./throwAnimation";
import type { ThrowSettings } from "@/lib/game/physics";
import type { Point } from "@/lib/game/holes";
import type { Straddle } from "@/lib/game/straddle";

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

// Plant one foot behind the lie and reach the other out beside the tree.
export function applyStraddle(
  model: AvatarModel,
  rig: ReturnType<typeof createThrowRig>,
  stance: Straddle,
  lie: Point,
  settings: ThrowSettings | undefined,
  t: number | null,
  putting = false,
) {
  const a = stance.aim * Math.PI / 180;
  const side = stance.side;
  const forward = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
  const right = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  const origin = new THREE.Vector3(lie.x, 0, -lie.z);
  const local = (p: Point) => {
    const v = new THREE.Vector3(p.x, 0, -p.z).sub(origin);
    return { x: v.dot(right), f: v.dot(forward) };
  };
  const point = (x: number, f: number, y = 0) =>
    origin.clone().addScaledVector(right, x).addScaledVector(forward, f).setY(y);

  const rear = local(stance.rear);
  const outer = local(stance.outer);
  const tree = local(stance.tree);
  const releasePoint = local(stance.release);
  const forehand = settings?.style === "forehand" && !putting;

  const kneeling = stance.low !== undefined;
  let bodyX = stance.kneelingOnly ? 0 : THREE.MathUtils.lerp(rear.x, outer.x, 0.78);
  const bodyF = stance.kneelingOnly ? -0.12 : THREE.MathUtils.lerp(rear.f, outer.f, 0.78);

  // Move the hips toward the chosen side if they would overlap the trunk.
  const hipClearance = stance.radius + 0.30;
  for (let i = 0; i < 30 && Math.hypot(bodyX - tree.x, bodyF - tree.f) < hipClearance; i++) {
    bodyX += side * 0.03;
  }

  const time = t ?? 0;
  const load = t === null ? 0 : smooth(time / 0.6) * (1 - smooth((time - 0.72) / 0.28));
  const swing = t === null ? 0 : smooth((time - 0.72) / 0.28);
  const follow = t === null ? 0 : smooth((time - 1) / 0.35);

  const baseYaw = putting ? 0.25 : forehand ? -0.25 : 0.65;
  const yaw = baseYaw + (forehand ? -0.35 : 0.35) * load - (forehand ? -0.25 : 0.55) * swing;

  model.group.position.copy(origin);
  model.group.rotation.set(0, -a, 0);
  model.body.position.set(bodyX, -0.06 - load * 0.04, -bodyF);
  model.body.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

  // Lean the upper body away from the tree.
  const shoulderClearance = stance.radius + 0.30;
  const depth = bodyF - tree.f;
  const lateralNeeded = Math.sqrt(Math.max(0, shoulderClearance * shoulderClearance - depth * depth));
  const needed = lateralNeeded - (bodyX - tree.x) * side;
  const lean = stance.kneelingOnly ? 0 : THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(needed / 0.55, 0, 0.6)), 0.12, 0.5);
  const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -side * lean);
  if (kneeling) {
    model.body.position.y = -0.46;
    tilt.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.35));
  }
  model.torso.quaternion.copy(model.body.quaternion.clone().invert().multiply(tilt).multiply(model.body.quaternion));
  model.head.rotation.set(0, -yaw * 0.9, 0);
  model.group.updateMatrixWorld(true);

  const rearFoot = point(rear.x, rear.f, 0.08);
  const outerFoot = point(outer.x, outer.f, 0.08);
  const feet: [THREE.Vector3, THREE.Vector3] = side < 0 ? [outerFoot, rearFoot] : [rearFoot, outerFoot];

  // Bend the knees enough for both feet to stay on the ground.
  for (let i = 0; i < 2; i++) {
    const hip = model.legs[i].getWorldPosition(new THREE.Vector3());
    const foot = feet[i];
    const horizontal = Math.hypot(hip.x - foot.x, hip.z - foot.z);
    const vertical = Math.sqrt(Math.max(0.04, (0.79 * model.height) ** 2 - horizontal * horizontal));
    const excess = hip.y - foot.y - vertical;
    if (excess > 0) {
      model.body.position.y -= excess;
      model.group.updateMatrixWorld(true);
    }
  }

  const shoulder = model.arms[1].getWorldPosition(new THREE.Vector3());
  const shoulderLocal = shoulder.clone().sub(origin);
  const shoulderX = shoulderLocal.dot(right);
  const shoulderF = shoulderLocal.dot(forward);

  // Hold and release the disc on the outside of the tree.
  const outward = side;
  let handX = shoulderX + outward * 0.30;
  let handF = shoulderF + 0.25;
  let handY = shoulder.y + 0.02;
  let discX = outward * 0.85;
  let discF = 0.53;

  if (t !== null) {
    const reachX = THREE.MathUtils.lerp(handX, shoulderX + outward * 0.05, load);
    const reachF = THREE.MathUtils.lerp(handF, shoulderF - 0.30, load);
    handX = THREE.MathUtils.lerp(reachX, releasePoint.x, swing);
    handF = THREE.MathUtils.lerp(reachF, 0.25, swing);
    handF += follow * 0.08;
    handY -= load * 0.08;
    handY += Math.sin((settings?.launch ?? 0) * Math.PI / 180) * 0.15 * swing;
    discX = THREE.MathUtils.lerp(outward * 0.85, 0, swing);
    discF = THREE.MathUtils.lerp(0.53, 1, swing);
    if (load > 0) {
      discX = THREE.MathUtils.lerp(discX, outward * 0.8, load);
      discF = THREE.MathUtils.lerp(discF, -0.6, load);
    }
  }

  if (kneeling) handY = stance.low!;
  if (stance.kneelingOnly) {
    handX = shoulderX + (t === null ? outward * 0.2 : outward * 0.2 * (1 - swing));
    handF = shoulderF + 0.25 - load * 0.4 + swing * 0.2;
  }
  const hand = point(handX, handF, handY);
  // Keep the hand within the arm's reach.
  const arm = hand.clone().sub(shoulder);
  if (arm.length() > 0.55 * model.height) hand.copy(shoulder).addScaledVector(arm.normalize(), 0.55 * model.height);

  const leftShoulder = model.arms[0].getWorldPosition(new THREE.Vector3());
  const leftHand = leftShoulder.clone()
    .addScaledVector(right, side < 0 ? -0.30 : 0.05)
    .addScaledVector(forward, side < 0 ? 0.05 : -0.15);
  leftHand.y -= 0.40;

  const actualHand = rig.holdOut(hand, {
    feet,
    footYaw: [-side * 0.15, -side * 0.15],
    leftHand,
    leftLift: 0,
  });
  const grip = right.clone().multiplyScalar(discX).addScaledVector(forward, discF).normalize();
  return { hand: actualHand, grip };
}
