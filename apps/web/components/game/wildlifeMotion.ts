import type * as THREE from "three";
import { inWater, type Hole, type Point, type Water } from "@/lib/game/holes";
import { hasTerrain, terrainHeight } from "@/lib/game/terrain";
import type { Perch } from "@/lib/game/coursePerches";

export type Spot = Point & { y: number };

export function waterSurface(hole: Hole, water: Water, p: Point) {
  const large = Math.max(water.rx, water.rz) >= 16;
  const level = large || !hasTerrain(hole) ? terrainHeight(hole, water) : terrainHeight(hole, p);
  return level + 0.06;
}

export function shorePoint(water: Water, angle: number, margin: number): Point {
  const lx = Math.cos(angle) * (water.rx + margin);
  const lz = Math.sin(angle) * (water.rz + margin);
  const c = Math.cos(water.rotation);
  const s = Math.sin(water.rotation);
  return { x: water.x + lx * c + lz * s, z: water.z - lx * s + lz * c };
}

export function swimPoint(hole: Hole, water: Water, angle: number, reach: number, bob: number): Spot {
  const p = shorePoint(water, angle, -(Math.min(water.rx, water.rz) * (1 - reach)));
  const inside = inWater(p, water, -0.8) ? p : { x: water.x, z: water.z };
  return { ...inside, y: waterSurface(hole, water, inside) + 0.07 + bob };
}

export function cruisePoint(hole: Hole, center: Point, radius: number, height: number, phase: number, flap: number, clock: number): Spot {
  const drift = Math.sin(clock * 0.37 + radius) * 1.6;
  return {
    x: center.x + Math.cos(phase) * (radius + drift),
    y: terrainHeight(hole, center) + height + Math.sin(clock * 0.55 + radius) * 0.85 + Math.sin(clock * 1.3 + flap) * 0.18,
    z: center.z + Math.sin(phase) * (radius * 0.78 + drift * 0.4),
  };
}

export function swoopPoint(from: Spot, perch: Perch, t: number): Spot {
  const k = t * t * (3 - 2 * t);
  const dip = Math.sin(t * Math.PI) * Math.min(2.4, Math.max(0.4, from.y - perch.y) * 0.35);
  return {
    x: from.x + (perch.x - from.x) * k,
    y: from.y + (perch.y + 0.08 - from.y) * k + (t < 0.72 ? dip * (1 - t) : 0),
    z: from.z + (perch.z - from.z) * k,
  };
}

export function foldWings(wings: THREE.Object3D[]) {
  wings[0].rotation.set(0.15, 0, -1.15);
  wings[1].rotation.set(0.15, 0, 1.15);
  const left = wings[0].children[1];
  const right = wings[1].children[1];
  if (left) left.rotation.z = 0.4;
  if (right) right.rotation.z = -0.4;
}

export function flapWings(wings: THREE.Object3D[], flap: number, effort: number, time: number, seed: number) {
  const flapping = effort > 0.38;
  const amount = flapping ? Math.sin(flap) * (0.22 + 0.5 * effort) : 0.08 + Math.sin(time * 1.1 + seed) * 0.04;
  wings[0].rotation.set(0, 0, -amount);
  wings[1].rotation.set(0, 0, amount);
  if (wings[0].children[1]) wings[0].children[1].rotation.z = -amount * 0.55;
  if (wings[1].children[1]) wings[1].children[1].rotation.z = amount * 0.55;
}
