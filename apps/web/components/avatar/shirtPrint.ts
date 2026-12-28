import * as THREE from "three";
import type { Avatar } from "@/lib/game/avatar";

const FONT = "Arial, Helvetica, sans-serif";

function inkFor(shirt: string) {
  const n = parseInt(shirt.slice(1), 16);
  const luminance = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return luminance > 0.55 ? "#111827" : "#ffffff";
}

function lines(text: string, max: number) {
  const words = text.split(/\s+/);
  if (text.length <= max || words.length < 2) return [text];
  let best = 1;
  let gap = Infinity;
  for (let i = 1; i < words.length; i++) {
    const diff = Math.abs(words.slice(0, i).join(" ").length - words.slice(i).join(" ").length);
    if (diff < gap) { gap = diff; best = i; }
  }
  return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
}

/** Prints the player's name and shirt sponsor on the front and back of the torso. */
export function addShirtPrint(torso: THREE.Object3D, avatar: Avatar, width: number, height: number, depth: number, shadows: boolean) {
  const name = avatar.shirtName?.trim().toUpperCase() ?? "";
  const sponsor = avatar.shirtSponsor?.trim() ?? "";
  if (!name && !sponsor) return () => {};

  const half = 0.185 * width;
  const top = 0.57 * height - 0.02;
  const bottom = 0.16;
  const tall = top - bottom;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = Math.round(512 * tall / (half * 2));
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  const ink = inkFor(avatar.shirt);
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const block = (text: string, y: number, room: number, weight: number) => {
    const fit = (rows: string[]) => {
      ctx.font = `${weight} 100px ${FONT}`;
      const widest = Math.max(...rows.map((row) => ctx.measureText(row).width));
      return Math.min(150, room / (rows.length * 1.05), 49000 / widest);
    };
    const split = lines(text, 10);
    const rows = fit([text]) >= fit(split) ? [text] : split;
    const px = fit(rows);
    ctx.font = `${weight} ${px}px ${FONT}`;
    rows.forEach((row, i) => ctx.fillText(row, 256, y + px * (i + 0.5) * 1.05));
    return y + px * rows.length * 1.05;
  };

  const room = canvas.height - 24;
  let y = 12;
  if (name) y = block(name, y, sponsor ? room * 0.42 : room * 0.6, 800);
  if (sponsor) {
    if (name) {
      y += 14;
      ctx.fillRect(116, y, 280, 5);
      y += 19;
    }
    block(sponsor, y, canvas.height - y - 12, 900);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const chestBottom = 0.045 * height;
  const chestTop = 0.595 * height;
  const surface = (x: number, py: number) => {
    let z = 0;
    if (py >= chestBottom && py <= chestTop) {
      const r = 0.2 + 0.03 * (py - chestBottom) / (chestTop - chestBottom);
      const u = x / (r * width);
      if (Math.abs(u) < 1) z = r * 0.62 * depth * Math.sqrt(1 - u * u);
    }
    const sx = x / (0.25 * width);
    const sy = (py - 0.57 * height) / 0.12;
    const q = 1 - sx * sx - sy * sy;
    if (q > 0) z = Math.max(z, 0.145 * depth * Math.sqrt(q));
    return z + 0.006;
  };

  const patch = (size: number) => {
    const geometry = new THREE.PlaneGeometry(1, 1, 24, 16);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) * half * 2 * size;
      const py = bottom + (position.getY(i) + 0.5) * tall * size;
      position.setXYZ(i, x, py, surface(x, py));
    }
    geometry.computeVertexNormals();
    return geometry;
  };
  const geometry = patch(1);

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    roughness: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "shirt-print";
  mesh.receiveShadow = shadows;
  torso.add(mesh);
  // Leave room for a polo's button placket.
  const front = new THREE.Mesh(avatar.shirtStyle === "polo" ? patch(0.85) : geometry, material);
  front.name = "shirt-print-front";
  front.rotation.y = Math.PI;
  front.receiveShadow = shadows;
  torso.add(front);

  return () => {
    texture.dispose();
    material.dispose();
  };
}
