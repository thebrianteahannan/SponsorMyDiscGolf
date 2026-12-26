import * as THREE from "three";

export const STAMP_TEXT = "SPONSOR MY DISC GOLF";

export function createStampTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);

  ctx.clearRect(0, 0, 1024, 1024);
  ctx.strokeStyle = "rgba(20, 16, 8, 0.9)";
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(512, 512, 420, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#161208";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = ["SPONSOR", "MY DISC", "GOLF"];
  ctx.font = "700 132px Oswald, Rajdhani, sans-serif";
  const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
  const size = Math.min(132, (132 * 660) / widest);
  ctx.font = `700 ${size}px Oswald, Rajdhani, sans-serif`;
  lines.forEach((line, index) => {
    ctx.fillText(line, 512, 512 + (index - 1) * size * 1.1);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
