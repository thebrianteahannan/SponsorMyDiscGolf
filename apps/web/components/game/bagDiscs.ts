import * as THREE from "three";
import { flightFor, flightLabel, type Disc, type DiscType, type Stability } from "@/lib/game/physics";

/** Bag discs are sized against the player, at the same 1.5x scale as the basket. */
export const BAG_DISC_RADIUS = 0.16;

const SHAPES: Record<DiscType, { plate: number; depth: number; dome: number; edge: number }> = {
  Putter: { plate: 0.9, depth: 0.2, dome: 0.02, edge: 0.09 },
  Approach: { plate: 0.87, depth: 0.18, dome: 0.03, edge: 0.07 },
  Midrange: { plate: 0.8, depth: 0.15, dome: 0.055, edge: 0.04 },
  Fairway: { plate: 0.74, depth: 0.12, dome: 0.06, edge: 0.032 },
  Driver: { plate: 0.66, depth: 0.11, dome: 0.075, edge: 0.025 },
};

export function bagDiscGeometry(type: DiscType) {
  const s = SHAPES[type];
  const top = 0.07, shoulder = top - s.dome, bottom = shoulder - s.depth;
  const blunt = type === "Putter" || type === "Approach";
  const nose = shoulder - s.depth * (blunt ? 0.32 : 0.48);
  const points: Array<[number, number]> = [
    [0, top], [0.25, top - s.dome * 0.12], [0.48, top - s.dome * 0.45], [s.plate - 0.08, shoulder + 0.008], [s.plate, shoulder - 0.008],
    [s.plate + (1 - s.plate) * (blunt ? 0.7 : 0.5), shoulder - s.depth * (blunt ? 0.14 : 0.28)], [0.985, nose], [1, nose - s.edge * 0.45],
    [0.985, nose - s.edge], [blunt ? 0.96 : 0.94, bottom + 0.008], [blunt ? 0.93 : 0.91, bottom], [blunt ? 0.9 : 0.885, bottom + 0.012],
    [s.plate - 0.015, shoulder - 0.045], [s.plate - 0.06, shoulder - 0.025], [0.4, top - 0.045], [0, top - 0.035],
  ];
  const curve = new THREE.CatmullRomCurve3(points.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, "centripetal");
  const sampled = curve.getPoints(36).reverse().map((p) => new THREE.Vector2(Math.max(0, Math.min(1, p.x)), p.y));
  const geometry = new THREE.LatheGeometry(sampled, 48);
  const position = geometry.attributes.position, normal = geometry.attributes.normal, uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    if (normal.getY(i) < -0.2) uv.setXY(i, 0.02, 0.02);
    else uv.setXY(i, 0.5 + position.getX(i) * 0.5, 0.5 - position.getZ(i) * 0.5);
  }
  geometry.translate(0, -(top + bottom) / 2, 0);
  geometry.scale(BAG_DISC_RADIUS, BAG_DISC_RADIUS, BAG_DISC_RADIUS);
  geometry.computeBoundingSphere();
  return geometry;
}

function seeded(seed: number) {
  let s = seed * 7919 + 13;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function shade(hex: string, amount: number) {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color(amount > 0 ? 0xffffff : 0x000000), Math.abs(amount));
  return `#${c.getHexString()}`;
}

function emblem(ctx: CanvasRenderingContext2D, type: DiscType, variant: number) {
  ctx.lineWidth = 7;
  ctx.beginPath();
  if (type === "Putter") {
    ctx.moveTo(0, -70); ctx.lineTo(0, 40);
    ctx.moveTo(-40, -62); ctx.lineTo(40, -62);
    for (const x of [-34, -17, 0, 17, 34]) { ctx.moveTo(x, -60); ctx.lineTo(x * 0.4, 0); }
    ctx.moveTo(-36, 0); ctx.lineTo(36, 0); ctx.lineTo(24, 18); ctx.lineTo(-24, 18); ctx.closePath();
  } else if (type === "Approach") {
    ctx.arc(0, -15, 46, 0, Math.PI * 2);
    ctx.moveTo(26, -15); ctx.arc(0, -15, 26, 0, Math.PI * 2);
    ctx.moveTo(8, -15); ctx.arc(0, -15, 8, 0, Math.PI * 2);
  } else if (type === "Midrange") {
    ctx.moveTo(-70, 30); ctx.lineTo(-25, -40); ctx.lineTo(0, -10); ctx.lineTo(30, -65); ctx.lineTo(75, 30); ctx.closePath();
    ctx.moveTo(18, -45); ctx.lineTo(30, -35); ctx.lineTo(42, -45);
  } else if (type === "Fairway") {
    ctx.moveTo(0, -75); ctx.lineTo(30, -30); ctx.lineTo(14, -30); ctx.lineTo(42, 8); ctx.lineTo(-42, 8); ctx.lineTo(-14, -30); ctx.lineTo(-30, -30); ctx.closePath();
    ctx.moveTo(0, 8); ctx.lineTo(0, 34);
  } else {
    ctx.moveTo(14, -78); ctx.lineTo(-34, -6); ctx.lineTo(-4, -6); ctx.lineTo(-16, 40); ctx.lineTo(36, -26); ctx.lineTo(6, -26); ctx.closePath();
  }
  if (variant) { ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1; } else ctx.stroke();
}

/** Paints molded plastic and a foil stamp onto a disc face. */
export function paintBagDisc(canvas: HTMLCanvasElement, disc: Disc, stability: Stability, index: number) {
  const size = canvas.width;
  const ctx = canvas.getContext("2d")!;
  const rand = seeded(index + 1);
  const variant = index % 2;
  ctx.setTransform(size / 512, 0, 0, size / 512, 0, 0);
  const plastic = variant ? `#${new THREE.Color(disc.color).offsetHSL(0.035, 0, -0.04).getHexString()}` : disc.color;
  ctx.fillStyle = plastic;
  ctx.fillRect(0, 0, 512, 512);
  ctx.save();
  ctx.translate(256, 256);
  const light = shade(plastic, 0.4), dark = shade(plastic, -0.35);
  if (variant) {
    // Burst plastic.
    for (let i = 0; i < 70; i++) {
      ctx.rotate(Math.PI * 2 / 70 + rand() * 0.05);
      ctx.fillStyle = i % 3 ? light : dark;
      ctx.globalAlpha = 0.18 + rand() * 0.25;
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.quadraticCurveTo(130, -18, 270, -6 - rand() * 10);
      ctx.lineTo(270, 8);
      ctx.quadraticCurveTo(130, 6, 20, 0);
      ctx.fill();
    }
  } else {
    // Swirled plastic.
    ctx.lineCap = "round";
    for (let i = 0; i < 26; i++) {
      ctx.rotate(rand() * Math.PI * 2);
      ctx.strokeStyle = i % 2 ? light : dark;
      ctx.globalAlpha = 0.12 + rand() * 0.14;
      ctx.lineWidth = 6 + rand() * 16;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(80, -60 - rand() * 40, 170, 50, 270, -20 + rand() * 40);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  ctx.save();
  ctx.translate(256, 256);
  const plate = SHAPES[disc.type].plate * 256;
  const rim = ctx.createRadialGradient(0, 0, plate - 10, 0, 0, 256);
  rim.addColorStop(0, "rgba(0,0,0,0)");
  rim.addColorStop(0.15, "rgba(0,0,0,0.12)");
  rim.addColorStop(1, "rgba(255,255,255,0.12)");
  ctx.fillStyle = rim;
  ctx.fillRect(-256, -256, 512, 512);
  // Scuffs from play.
  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 18; i++) {
    const a = rand() * Math.PI * 2, r = 150 + rand() * 95;
    ctx.beginPath();
    ctx.arc(0, 0, r, a, a + 0.05 + rand() * 0.15);
    ctx.stroke();
  }

  const scale = Math.min(1, SHAPES[disc.type].plate / 0.8);
  ctx.scale(scale, scale);
  const base = new THREE.Color(disc.color);
  const bright = base.r * 0.2126 + base.g * 0.7152 + base.b * 0.0722 > 0.25;
  const foil = ctx.createLinearGradient(-150, -150, 150, 150);
  const tones = bright ? (variant ? ["#1d2a44", "#3c4f78", "#141c2e"] : ["#22282d", "#4a535b", "#1a1e22"]) : ["#fff6d8", "#e8c56a", "#fffbe8"];
  tones.forEach((t, i) => foil.addColorStop(i / 2, t));
  ctx.strokeStyle = ctx.fillStyle = foil;
  ctx.globalAlpha = 1;
  ctx.lineWidth = 7;
  ctx.beginPath();
  if (variant) for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; ctx.lineTo(Math.cos(a) * 160, Math.sin(a) * 160); }
  else ctx.arc(0, 0, 152, 0, Math.PI * 2);
  ctx.closePath();
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, variant ? 132 : 142, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 20px Arial, sans-serif";
  ctx.fillText("SPONSOR MY DISC GOLF", 0, -100, 190);
  ctx.save();
  ctx.translate(0, -8);
  ctx.scale(0.8, 0.8);
  emblem(ctx, disc.type, variant);
  ctx.restore();
  ctx.font = `800 ${disc.type.length > 7 ? 34 : 40}px Arial, sans-serif`;
  ctx.fillText(disc.type.toUpperCase(), 0, 58, 220);
  ctx.font = "800 30px Arial, sans-serif";
  ctx.fillText(flightLabel(flightFor(disc, stability)), 0, 98);
  ctx.restore();
}
