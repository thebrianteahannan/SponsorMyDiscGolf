import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { createThrowRig } from "./throwAnimation";

type Rig = ReturnType<typeof createThrowRig>;

export function poseMarshal(model: AvatarModel, rig: Rig, at: THREE.Vector3, yaw: number, ground: (p: THREE.Vector3) => number, o: {
  walk: number; phase: number; lean: number; head: number; twist?: number; kick?: number; drop?: number;
  right?: [number, number, number]; left?: [number, number, number]; mix?: number; elbows?: boolean;
}) {
  const facing = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const side = new THREE.Vector3(-facing.z, 0, facing.x);
  const base = at.clone().setY(ground(at) - (o.drop ?? 0));
  model.group.position.copy(base);
  model.group.rotation.set(0, yaw, 0);
  model.body.position.set(0, -0.03 + Math.abs(Math.cos(o.phase)) * 0.025 * o.walk - (o.drop ?? 0) * 0.15, 0);
  model.body.quaternion.identity();
  model.torso.rotation.set(-o.lean - 0.05 * o.walk, (o.twist ?? 0) + Math.sin(o.phase) * 0.08 * o.walk, 0, "YXZ");
  model.head.rotation.set(o.head, 0, 0);
  model.group.updateMatrixWorld(true);
  const point = (x: number, f: number, y: number) => {
    const p = base.clone().addScaledVector(side, x).addScaledVector(facing, f);
    p.y = ground(p) + y;
    return p;
  };
  const width = model.arms[1].position.x / 0.27;
  const h = model.height;
  const swing = Math.sin(o.phase) * o.walk;
  const kick = o.kick ?? 0;
  const feet: [THREE.Vector3, THREE.Vector3] = [
    point(-0.14 * width, swing * 0.26, 0.08 + Math.max(0, Math.cos(o.phase)) * 0.1 * o.walk),
    point(0.14 * width, -swing * 0.26 + kick * 0.55, 0.08 + kick * 0.42 + Math.max(0, -Math.cos(o.phase)) * 0.1 * o.walk),
  ];
  const right = point(0.3 * width, 0.04 + swing * 0.2, 0.92 * h);
  const left = point(-0.3 * width, 0.04 - swing * 0.2, 0.92 * h);
  if (o.right) right.lerp(point(o.right[0], o.right[1], o.right[2] * h), o.mix ?? 1);
  if (o.left) left.lerp(point(o.left[0], o.left[1], o.left[2] * h), o.mix ?? 1);
  const flare = o.elbows ? {
    elbow: side.clone().addScaledVector(facing, -0.4).setY(-0.12),
    leftElbow: side.clone().negate().addScaledVector(facing, -0.4).setY(-0.12),
  } : {};
  rig.holdOut(right, { feet, footYaw: [0, 0], leftHand: left, leftLift: kick * 0.4, ...flare });
}
