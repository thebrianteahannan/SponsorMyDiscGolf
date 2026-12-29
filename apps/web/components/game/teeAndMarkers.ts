import * as THREE from "three";
import { holeBounds, type Hole, type Point } from "@/lib/game/holes";
import { COLOR_LOOK } from "@/lib/game/layouts";
import { terrainHeight } from "@/lib/game/terrain";
import { addTeeMulch } from "./teeMulch";

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);

export function addTeeAndMarkers(scene: THREE.Scene, tee: Point, bounds: ReturnType<typeof holeBounds>, shadows: boolean, hole?: Hole) {
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.08, 3),
    new THREE.MeshStandardMaterial({ color: 0xaaa69a, roughness: 0.9 }),
  );
  pad.position.copy(vec(tee.x, 0.04, tee.z));
  pad.receiveShadow = shadows;
  scene.add(pad);
  if (hole?.band) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.03, 0.18),
      new THREE.MeshStandardMaterial({ color: COLOR_LOOK[hole.band].pad, roughness: 0.7 }),
    );
    stripe.position.copy(vec(tee.x, 0.09, tee.z - 1.2));
    scene.add(stripe);
  }
  for (const spot of hole?.tees ?? []) {
    if (Math.hypot(spot.x - tee.x, spot.z - tee.z) < 0.35) continue;
    const extra = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.08, 3),
      new THREE.MeshStandardMaterial({ color: COLOR_LOOK[spot.color].pad, roughness: 0.9 }),
    );
    extra.position.copy(vec(spot.x, 0.04 + terrainHeight(hole, spot), spot.z));
    extra.receiveShadow = shadows;
    scene.add(extra);
  }
  addTeeMulch(scene, tee, shadows);
  // Boundary markers show where the playable area ends.
  const markerGeometry = new THREE.CylinderGeometry(0.08, 0.08, 0.8, 6);
  const markerMaterial = new THREE.MeshStandardMaterial({ color: 0xf4f1ea });
  const markerPositions: Point[] = [];
  for (let x = bounds.minX; x <= bounds.maxX; x += 10) {
    markerPositions.push({ x, z: bounds.minZ }, { x, z: bounds.maxZ });
  }
  for (let z = bounds.minZ; z <= bounds.maxZ; z += 10) {
    markerPositions.push({ x: bounds.minX, z }, { x: bounds.maxX, z });
  }
  const markers = new THREE.InstancedMesh(markerGeometry, markerMaterial, markerPositions.length);
  const dummy = new THREE.Object3D();
  markerPositions.forEach((p, i) => {
    dummy.position.copy(vec(p.x, 0.4 + terrainHeight(hole, p), p.z));
    dummy.updateMatrix();
    markers.setMatrixAt(i, dummy.matrix);
  });
  scene.add(markers);
}
