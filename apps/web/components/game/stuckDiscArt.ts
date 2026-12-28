export type StuckArt = {
  time: number;
  color: string;
  hits: number;
  shake: number;
  /** 0 while lodged, 1 when on the ground. */
  fall: number;
  toss: { t: number; hit: boolean; offset: number } | null;
  poke: number | null;
  sponsor: string;
  leaves: { x: number; y: number; vx: number; vy: number; life: number }[];
};

export const ART_W = 360;
export const ART_H = 260;
export const DISC_X = 214;
export const DISC_Y = 88;

export function drawStuckDisc(canvas: HTMLCanvasElement, a: StuckArt) {
  const ctx = canvas.getContext("2d")!;
  const sky = ctx.createLinearGradient(0, 0, 0, ART_H);
  sky.addColorStop(0, "#7fb8e6");
  sky.addColorStop(1, "#d7ecf5");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, ART_W, ART_H);
  ctx.fillStyle = "#4f8a3c";
  ctx.fillRect(0, 228, ART_W, 32);

  const sway = Math.sin(a.time * 40) * a.shake * 4;
  ctx.fillStyle = "#6b4a2f";
  ctx.fillRect(128, 70, 26, 162);
  ctx.strokeStyle = "#6b4a2f";
  ctx.lineCap = "round";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(145, 120);
  ctx.lineTo(250 + sway, 92);
  ctx.stroke();

  const blobs: [number, number, number, string][] = [
    [110, 60, 48, "#2f6b2c"], [170, 40, 52, "#3a7d33"], [235, 58, 44, "#2f6b2c"], [140, 95, 38, "#3f8a38"], [270, 80, 28, "#3a7d33"],
  ];
  for (const [x, y, r, c] of blobs) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x + sway, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#5a3d26";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(170 + sway, 100);
  ctx.lineTo(255 + sway, 94);
  ctx.stroke();

  const fall = a.fall * a.fall;
  const dx = DISC_X + sway * (1 - a.fall) + a.fall * 30;
  const dy = DISC_Y + (232 - DISC_Y) * fall;
  ctx.save();
  ctx.translate(dx, dy);
  ctx.rotate(a.fall > 0 ? a.fall * Math.PI * 4 * (1 - a.fall) : -0.35 + a.hits * 0.22 + sway * 0.04);
  ctx.fillStyle = a.color;
  ctx.strokeStyle = "rgba(0,0,0,0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (a.fall === 0) {
    ctx.fillStyle = "#4a9a40";
    for (const [x, y] of [[196, 78], [234, 98]] as const) {
      ctx.beginPath();
      ctx.arc(x + sway, y, 9 - a.hits * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The player standing beneath the tree.
  ctx.fillStyle = "#26364d";
  ctx.fillRect(72, 205, 7, 30);
  ctx.fillRect(83, 205, 7, 30);
  ctx.fillStyle = "#3dff6e";
  ctx.fillRect(69, 176, 24, 32);
  ctx.fillStyle = "#d9a47c";
  ctx.beginPath();
  ctx.arc(81, 166, 10, 0, Math.PI * 2);
  ctx.fill();

  if (a.toss) {
    const t = a.toss.t;
    const tx = DISC_X + (a.toss.hit ? 0 : a.toss.offset);
    const ty = DISC_Y + (a.toss.hit ? 0 : 18);
    const x = 92 + (tx - 92) * t;
    const y = 180 + (ty - 180) * t - Math.sin(t * Math.PI) * 30;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 14);
    ctx.strokeStyle = "#7a5230";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(12, 0);
    ctx.stroke();
    ctx.restore();
  }

  if (a.poke !== null) {
    const reach = Math.min(1, a.poke * 1.6);
    const jab = a.poke > 0.62 ? Math.sin((a.poke - 0.62) * 30) * 5 : 0;
    const sx = 92, sy = 186;
    const ex = sx + (DISC_X - sx) * reach + jab, ey = sy + (DISC_Y + 6 - sy) * reach - jab;
    ctx.strokeStyle = "#c8ced4";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    const angle = Math.atan2(ey - sy, ex - sx);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    ctx.fillStyle = "#e0662f";
    ctx.fillRect(-6, -5, 40, 10);
    ctx.restore();
    ctx.strokeStyle = "#c8ced4";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ex + 4, ey - 4, 6, Math.PI * 0.6, Math.PI * 2.1);
    ctx.stroke();
    if (a.sponsor) {
      ctx.font = "bold 12px Arial, sans-serif";
      const w = Math.min(150, ctx.measureText(a.sponsor).width + 12);
      const lx = sx + (ex - sx) * 0.45, ly = sy + (ey - sy) * 0.45;
      ctx.fillStyle = "#17232e";
      ctx.fillRect(lx + 6, ly, w, 18);
      ctx.fillStyle = "#3dff6e";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(a.sponsor, lx + 12, ly + 9, w - 12);
    }
  }

  ctx.fillStyle = "#5aa84a";
  for (const l of a.leaves) {
    ctx.beginPath();
    ctx.ellipse(l.x, l.y, 4, 2, l.life * 5, 0, Math.PI * 2);
    ctx.fill();
  }
}
