import * as THREE from "three";
import type { Hole } from "@/lib/game/holes";
import { hasTerrain, terrainHeight } from "@/lib/game/terrain";
import { subdividedCircle } from "./sceneTerrain";

/** Draw ponds and lakes. Large water stays level instead of following every bump. */
export function addHoleWater(scene: THREE.Scene, hole: Hole) {
  if (!hole.water.length) return;
  const waterMaterial = new THREE.MeshStandardMaterial({ color: 0x287fa8, roughness: 0.18, metalness: 0.25, transparent: true, opacity: 0.92 });
  waterMaterial.side = THREE.DoubleSide;
  for (const w of hole.water) {
    const large = Math.max(w.rx, w.rz) >= 16;
    const geometry = hasTerrain(hole) || large ? subdividedCircle(1, large ? 16 : 10, 48) : new THREE.CircleGeometry(1, 48);
    const positions = geometry.attributes.position;
    const level = terrainHeight(hole, w) + 0.04;
    for (let i = 0; i < positions.count; i++) {
      const u = positions.getX(i) * w.rx;
      const v = positions.getY(i) * w.rz;
      const c = Math.cos(w.rotation);
      const s = Math.sin(w.rotation);
      const x = u * c + v * s;
      const z = -u * s + v * c;
      const y = large ? level : 0.035 + terrainHeight(hole, { x: w.x + x, z: w.z + z });
      positions.setXYZ(i, w.x + x, y, -(w.z + z));
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, waterMaterial);
    mesh.name = "course-water";
    scene.add(mesh);
  }
}
