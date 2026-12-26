import * as THREE from "three";
import { DRIVER_PROFILE, PLATE_RADIUS } from "./profile";

function lathe(points: Array<[number, number]>, segments: number) {
  const geometry = new THREE.LatheGeometry(
    points.map(([radius, height]) => new THREE.Vector2(radius, height)),
    segments,
  );
  geometry.computeVertexNormals();
  return geometry;
}

export function createRimGeometry(segments: number) {
  const start = DRIVER_PROFILE.findIndex(([radius]) => radius >= PLATE_RADIUS);
  const end = DRIVER_PROFILE.findIndex(([radius, height]) => radius <= PLATE_RADIUS && height < 0);
  return lathe(DRIVER_PROFILE.slice(start, end + 1), segments);
}

export function createDiscGeometry(segments = 160) {
  return lathe(DRIVER_PROFILE, segments);
}
