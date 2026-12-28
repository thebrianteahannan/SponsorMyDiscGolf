import * as THREE from "three";
import type { Hole } from "@/lib/game/holes";
import { mandoGates } from "@/lib/game/mandos";
import { terrainHeight } from "@/lib/game/terrain";

function signTexture(side: 1 | -1) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 192;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ff7a1a";
  g.fillRect(0, 0, 256, 192);
  g.strokeStyle = "#111";
  g.lineWidth = 10;
  g.strokeRect(5, 5, 246, 182);
  g.fillStyle = "#111";
  g.font = "bold 44px Arial, sans-serif";
  g.textAlign = "center";
  g.fillText("MANDO", 128, 58);
  g.save();
  g.translate(128, 122);
  g.scale(side, 1);
  g.beginPath();
  g.moveTo(-90, -16); g.lineTo(20, -16); g.lineTo(20, -42); g.lineTo(92, 0);
  g.lineTo(20, 42); g.lineTo(20, 16); g.lineTo(-90, 16); g.closePath();
  g.fill();
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Adds mando poles with arrows pointing to the side the disc must pass. */
export function addMandos(scene: THREE.Scene, hole: Hole, shadows: boolean) {
  const gates = mandoGates(hole);
  const textures: THREE.Texture[] = [];
  if (!gates.length) return () => undefined;
  const signs = { 1: signTexture(1), [-1]: signTexture(-1) };
  textures.push(signs[1], signs[-1]);
  const orange = new THREE.MeshStandardMaterial({ color: "#ff7a1a", roughness: 0.6 });
  const white = new THREE.MeshStandardMaterial({ color: "#f4f1ea", roughness: 0.6 });
  const pole = new THREE.CylinderGeometry(0.09, 0.11, 0.6, 10);
  const board = new THREE.PlaneGeometry(2, 1.5);
  const faces = { 1: new THREE.MeshStandardMaterial({ map: signs[1], roughness: 0.7 }), [-1]: new THREE.MeshStandardMaterial({ map: signs[-1], roughness: 0.7 }) };
  const back = new THREE.MeshStandardMaterial({ color: "#ff7a1a", side: THREE.BackSide });
  for (const m of [orange, white, faces[1], faces[-1], back]) m.userData.mando = true;
  const line = new THREE.MeshBasicMaterial({ color: "#ff3b30", transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });

  for (const gate of gates) {
    const rx = Math.cos(gate.heading), rz = -Math.sin(gate.heading);
    for (const m of gate.markers) {
      const post = new THREE.Group();
      post.position.set(m.x, terrainHeight(hole, m), -m.z);
      // Face back toward the tee.
      post.rotation.y = -gate.heading;
      for (let i = 0; i < 6; i++) {
        const seg = new THREE.Mesh(pole, i % 2 ? white : orange);
        seg.position.y = 0.3 + i * 0.6;
        seg.castShadow = shadows;
        post.add(seg);
      }
      const front = new THREE.Mesh(board, faces[m.side]);
      front.position.set(0, 3.4, 0.12);
      const rear = new THREE.Mesh(board, back);
      rear.position.copy(front.position);
      post.add(front, rear);
      scene.add(post);

      // Mark the restricted side on the ground.
      const points: number[] = [];
      for (let i = 0; i <= 12; i++) {
        const d = -m.side * (0.3 + i * 1.2);
        const x = m.x + rx * d, z = m.z + rz * d;
        const y = terrainHeight(hole, { x, z }) + 0.06;
        const fx = Math.sin(gate.heading) * 0.25, fz = Math.cos(gate.heading) * 0.25;
        points.push(x - fx, y, -(z - fz), x + fx, y, -(z + fz));
      }
      const index: number[] = [];
      for (let i = 0; i < 12; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
      geo.setIndex(index);
      scene.add(new THREE.Mesh(geo, line));
    }
  }
  return () => textures.forEach((t) => t.dispose());
}
