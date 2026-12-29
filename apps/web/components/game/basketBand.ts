import * as THREE from "three";
import { COLOR_LOOK } from "@/lib/game/layouts";
import type { PinColor } from "@/lib/game/holes";

function noise(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

export function paintBand(ctx: CanvasRenderingContext2D, label: string, color: PinColor = "yellow") {
  const look = COLOR_LOOK[color];
  const g = ctx.createLinearGradient(0, 0, 0, 102);
  g.addColorStop(0, look.band[0]);
  g.addColorStop(0.5, look.band[1]);
  g.addColorStop(1, look.band[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2048, 102);
  ctx.fillStyle = look.stripe;
  ctx.fillRect(0, 10, 2048, 6);
  ctx.fillRect(0, 86, 2048, 6);
  const text = label.trim() || "DISC GOLF";
  let size = 44;
  ctx.fillStyle = look.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  do {
    ctx.font = `bold ${size}px Arial, sans-serif`;
    if (ctx.measureText(text).width <= 460) break;
    size -= 2;
  } while (size > 22);
  const slot = Math.max(ctx.measureText(text).width + 72, 420);
  const count = Math.max(2, Math.round(2048 / slot));
  for (let i = 0; i < count; i++) ctx.fillText(text, (i + 0.5) * (2048 / count), 53, slot - 24);
  const rand = noise(23);
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.08)" : "rgba(40,30,10,0.08)";
    ctx.fillRect(rand() * 2048, rand() * 102, 1 + rand() * 6, 1 + rand() * 2);
  }
  for (let i = 0; i < 30; i++) {
    ctx.strokeStyle = "rgba(255,245,210,0.25)";
    ctx.lineWidth = 1 + rand() * 2;
    const x = rand() * 2048;
    const y = 24 + rand() * 54;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 10 + rand() * 30, y + (rand() - 0.5) * 8);
    ctx.stroke();
  }
}

export function bandTexture(color: PinColor, label = "DISC GOLF") {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 102;
  const ctx = canvas.getContext("2d");
  if (ctx) paintBand(ctx, label, color);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}
