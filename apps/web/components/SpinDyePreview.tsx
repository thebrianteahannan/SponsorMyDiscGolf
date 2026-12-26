"use client";

import { useEffect, useRef } from "react";
import { renderSpinDye, type SpinDye } from "@/lib/spinDye";

export default function SpinDyePreview({
  design,
  spinning = false,
  animation = 0,
  className = "",
}: {
  design: SpinDye;
  spinning?: boolean;
  animation?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const size = spinning ? 512 : 256;
    canvas.width = size;
    canvas.height = size;
    const dye = renderSpinDye(design, size);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let angle = 0;
    let last = performance.now();
    const start = last;

    const draw = (now: number) => {
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (spinning && !reduced) angle -= delta * design.speed * design.direction;
      const progress = spinning && animation > 0 && !reduced ? Math.min(1, (now - start) / 2200) : 1;
      const center = size / 2;
      const radius = size / 2 - 4;
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.translate(center, center);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = design.base;
      ctx.fillRect(-center, -center, size, size);
      ctx.save();
      if (progress < 1) {
        ctx.beginPath();
        ctx.arc(0, 0, radius * progress, 0, Math.PI * 2);
        ctx.clip();
      }
      ctx.drawImage(dye, -center, -center);
      ctx.restore();

      const shade = ctx.createRadialGradient(0, 0, radius * 0.65, 0, 0, radius);
      shade.addColorStop(0, "rgba(0,0,0,0)");
      shade.addColorStop(0.65, "rgba(0,0,0,0.16)");
      shade.addColorStop(0.78, "rgba(255,255,255,0.22)");
      shade.addColorStop(1, "rgba(0,0,0,0.3)");
      ctx.fillStyle = shade;
      ctx.fillRect(-center, -center, size, size);

      if (design.showStamp) {
        ctx.strokeStyle = "rgba(20,16,8,0.9)";
        ctx.lineWidth = size * 0.01;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#161208";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `700 ${Math.round(size * 0.095)}px Oswald, Rajdhani, sans-serif`;
        ["SPONSOR", "MY DISC", "GOLF"].forEach((line, index) => {
          ctx.fillText(line, 0, (index - 1) * size * 0.095, radius * 0.96);
        });
      }
      ctx.restore();
      if (spinning && !reduced) frame = requestAnimationFrame(draw);
    };
    draw(last);
    return () => cancelAnimationFrame(frame);
  }, [design, spinning, animation]);

  return <canvas ref={canvasRef} role="img" aria-label={`${design.pattern} spin dye disc`} className={`block aspect-square w-full ${className}`} />;
}
