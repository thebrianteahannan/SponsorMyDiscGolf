"use client";

import { useRef, type PointerEvent } from "react";
import { basketOf, holeBounds, teeOf, type Hole, type Point } from "@/lib/game/holes";
import type { Frame } from "@/lib/game/physics";

export function mapBounds(hole: Hole) {
  const b = holeBounds(hole);
  // Trim some of the outer rough so the fairway is easier to see.
  const minX = b.minX + 15;
  const maxX = b.maxX - 15;
  const minZ = b.minZ + 12;
  const maxZ = b.maxZ - 15;
  return { minX, maxX, minZ, maxZ, width: maxX - minX, height: maxZ - minZ };
}

export default function HoleMap({
  hole,
  lie,
  trail,
  aim,
  onPick,
  draggable = false,
  className = "",
}: {
  hole: Hole;
  lie?: Point;
  trail?: Frame[];
  aim?: number;
  onPick?: (point: Point) => void;
  draggable?: boolean;
  className?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const b = mapBounds(hole);
  const unit = Math.max(b.width, b.height) / 100;
  const basket = basketOf(hole);
  const tee = teeOf(hole);

  function pick(event: PointerEvent<SVGSVGElement>) {
    if (!onPick || !ref.current) return;
    const svg = ref.current;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    onPick({ x: p.x, z: -p.y });
  }

  const ribbon = hole.path.map((p) => `${p.x},${-p.z}`).join(" ");
  const sampled = trail?.filter((_, i) => i % 3 === 0 || i === trail.length - 1) ?? [];

  return (
    <svg
      ref={ref}
      viewBox={`${b.minX} ${-b.maxZ} ${b.width} ${b.height}`}
      className={`block w-full rounded-lg bg-[#23452b] ${onPick ? "cursor-crosshair touch-none" : ""} ${className}`}
      role="img"
      aria-label={`Map of ${hole.name}`}
      onPointerDown={(e) => {
        if (draggable && onPick) e.currentTarget.setPointerCapture(e.pointerId);
        pick(e);
      }}
      onPointerMove={(e) => {
        if (draggable && e.currentTarget.hasPointerCapture(e.pointerId)) pick(e);
      }}
      onPointerUp={(e) => {
        if (draggable && e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      }}
    >
      <rect x={b.minX - 100} y={-b.maxZ - 100} width={b.width + 200} height={b.height + 200} fill="#23452b" />
      <polyline points={ribbon} fill="none" stroke="#4d8b43" strokeWidth={hole.fairwayWidth} strokeLinecap="round" strokeLinejoin="round" />
      {hole.water.map((w, i) => (
        <ellipse key={i} cx={w.x} cy={-w.z} rx={w.rx} ry={w.rz} transform={`rotate(${(w.rotation * 180) / Math.PI} ${w.x} ${-w.z})`} fill="#3b82b6" />
      ))}
      {hole.trees.map((t, i) => (
        <circle key={i} cx={t.x} cy={-t.z} r={1.7 * t.scale} fill={t.pine ? "#123b27" : "#173f22"} stroke="#315f32" strokeWidth={0.25 * unit} />
      ))}
      {sampled.length > 1 ? (
        <polyline points={sampled.map((p) => `${p.x},${-p.z}`).join(" ")} fill="none" stroke="#fff" strokeWidth={0.65 * unit} strokeDasharray={`${1.5 * unit} ${unit}`} />
      ) : null}
      {lie && aim !== undefined ? (
        <line
          x1={lie.x}
          y1={-lie.z}
          x2={lie.x + Math.sin((aim * Math.PI) / 180) * 18}
          y2={-(lie.z + Math.cos((aim * Math.PI) / 180) * 18)}
          stroke="#ffe066"
          strokeWidth={0.7 * unit}
        />
      ) : null}
      <rect x={tee.x - 1.5 * unit} y={-tee.z - 2 * unit} width={3 * unit} height={4 * unit} fill="#e5e0d2" />
      <circle cx={basket.x} cy={-basket.z} r={2.2 * unit} fill="#ffd23f" stroke="#111" strokeWidth={0.5 * unit} />
      {lie ? <circle cx={lie.x} cy={-lie.z} r={1.7 * unit} fill="#ff5c8a" stroke="#fff" strokeWidth={0.5 * unit} /> : null}
    </svg>
  );
}
