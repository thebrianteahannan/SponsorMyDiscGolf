import * as THREE from "three";
import { terrainHeight } from "@/lib/game/terrain";
import type { Hole } from "@/lib/game/holes";
import type { LostDisc } from "@/lib/game/stuckDisc";

function stamp(name: string, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#17202a";
  ctx.font = "bold 16px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name.slice(0, 14), 64, 64, 100);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Shows discs left in this hole's trees. */
export function showLostDiscs(scene: THREE.Scene, hole: Hole, discs: LostDisc[]) {
  const group = new THREE.Group();
  group.name = "lost-discs";
  const textures: THREE.Texture[] = [];
  for (const disc of discs) {
    const tree = hole.trees[disc.tree];
    if (!tree) continue;
    const map = stamp(disc.ownerName, disc.color);
    textures.push(map);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.02, 24),
      new THREE.MeshStandardMaterial({ map, roughness: 0.45 }),
    );
    const side = (disc.tree % 5) * 0.08;
    mesh.position.set(tree.x + 0.35 + side, terrainHeight(hole, tree) + disc.height, -(tree.z + 0.15));
    mesh.rotation.set(1.15, disc.tree * 0.4, 0.2);
    mesh.userData.lostId = disc.id;
    group.add(mesh);
  }
  scene.add(group);
  return () => {
    scene.remove(group);
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      const material = mesh.material as THREE.Material | undefined;
      material?.dispose();
    });
    textures.forEach((t) => t.dispose());
  };
}
