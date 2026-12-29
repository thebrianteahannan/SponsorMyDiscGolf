"use client";

import { useRef, type PointerEvent } from "react";
import { basketOf, distance, holeBounds, pointAlong, teeOf, type Hole, type Point } from "@/lib/game/holes";
import { COLOR_LOOK } from "@/lib/game/layouts";
import { TREE_TYPES, canopyWidth, hasTerrain, terrainHeight } from "@/lib/game/terrain";
import { courseDressing, woodedHole } from "@/lib/game/courseDressing";
import type { Frame } from "@/lib/game/physics";
import MandoMap from "./MandoMap";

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
      <polyline points={ribbon} fill="none" stroke={woodedHole(hole) ? "#6a6844" : "#4d8b43"} strokeWidth={hole.fairwayWidth} strokeLinecap="round" strokeLinejoin="round" />
      {hole.canopy && (
        <polyline points={ribbon} fill="none" stroke="#0d2b18" strokeOpacity={0.28} strokeWidth={canopyWidth(hole)} strokeLinejoin="round" />
      )}
      {hasTerrain(hole) && Array.from({ length: 24 }, (_, i) => {
        const a = pointAlong(hole.path, i / 24), b = pointAlong(hole.path, (i + 1) / 24);
        const h = terrainHeight(hole, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
        return (
          <line key={i} x1={a.x} y1={-a.z} x2={b.x} y2={-b.z}
            stroke={h >= 0 ? "#d8c08a" : "#102f35"} strokeOpacity={Math.min(0.55, Math.abs(h) / 25)}
            strokeWidth={hole.fairwayWidth} />
        );
      })}
      {courseDressing(hole).patches.map((p, i) => p.kind === "concrete" ? (
        <rect key={`p${i}`} x={p.x - p.rx} y={-p.z - p.rz} width={p.rx * 2} height={p.rz * 2} transform={`rotate(${(p.rotation * 180) / Math.PI} ${p.x} ${-p.z})`} fill="#c5c1b8" />
      ) : (
        <ellipse key={`p${i}`} cx={p.x} cy={-p.z} rx={p.rx} ry={p.rz} transform={`rotate(${(p.rotation * 180) / Math.PI} ${p.x} ${-p.z})`} fill={p.kind === "sand" ? "#d8c48a" : "#8a6844"} fillOpacity={0.9} />
      ))}
      {courseDressing(hole).bushes.map((b, i) => (
        <circle key={`b${i}`} cx={b.x} cy={-b.z} r={b.r} fill="#3d742f" />
      ))}
      {courseDressing(hole).limbs.map((limb, i) => (
        <line key={`l${i}`} x1={limb.x0} y1={-limb.z0} x2={limb.x1} y2={-limb.z1} stroke="#6b4a32" strokeWidth={0.45 * unit} strokeLinecap="round" />
      ))}
      {hole.water.map((w, i) => (
        <ellipse key={i} cx={w.x} cy={-w.z} rx={w.rx} ry={w.rz} transform={`rotate(${(w.rotation * 180) / Math.PI} ${w.x} ${-w.z})`} fill="#3b82b6" />
      ))}
      {hole.trees.map((t, i) => (
        <circle
          key={i}
          cx={t.x}
          cy={-t.z}
          r={t.kind === "overhanging" ? 3.6 * t.scale : t.kind === "oak" ? 2.4 * t.scale : t.kind === "birch" ? 1.15 * t.scale : 1.7 * t.scale}
          fill={t.kind ? TREE_TYPES.find((type) => type.id === t.kind)?.color : t.pine ? "#123b27" : "#173f22"}
          fillOpacity={t.kind === "overhanging" ? 0.65 : undefined}
          stroke="#315f32"
          strokeWidth={0.25 * unit}
        />
      ))}
      {hole.terrain?.mounds?.map((m, i) => (
        <g key={i} fill="none" stroke={m.height > 0 ? "#e6cf96" : "#8ecae6"} strokeWidth={0.35 * unit} opacity={0.8}>
          <circle cx={m.x} cy={-m.z} r={m.radius} strokeDasharray={`${unit} ${unit}`} />
          <circle cx={m.x} cy={-m.z} r={m.radius * 0.55} />
          <text x={m.x} y={-m.z} textAnchor="middle" dominantBaseline="central" fill={m.height > 0 ? "#e6cf96" : "#8ecae6"} stroke="none" fontSize={3 * unit}>
            {m.height > 0 ? "+" : "−"}
          </text>
        </g>
      ))}
      <MandoMap hole={hole} unit={unit} />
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
      {(hole.tees ?? []).filter((spot) => distance(spot, tee) > 0.35).map((spot) => (
        <rect key={`t${spot.color}${spot.x}`} x={spot.x - 1.2 * unit} y={-spot.z - 1.6 * unit} width={2.4 * unit} height={3.2 * unit} fill={COLOR_LOOK[spot.color].map} />
      ))}
      <rect x={tee.x - 1.5 * unit} y={-tee.z - 2 * unit} width={3 * unit} height={4 * unit} fill={hole.band ? COLOR_LOOK[hole.band].map : "#e5e0d2"} />
      {(hole.pins ?? []).filter((spot) => distance(spot, basket) > 0.4).map((spot) => (
        <circle key={`p${spot.color}${spot.x}`} cx={spot.x} cy={-spot.z} r={1.6 * unit} fill={COLOR_LOOK[spot.color].map} stroke="#111" strokeWidth={0.35 * unit} />
      ))}
      {hole.raisedBasket ? <circle cx={basket.x} cy={-basket.z} r={3.6 * unit} fill="none" stroke={hole.band ? COLOR_LOOK[hole.band].map : "#ffd23f"} strokeWidth={0.6 * unit} strokeDasharray={`${unit} ${unit}`} /> : null}
      <circle cx={basket.x} cy={-basket.z} r={2.2 * unit} fill={hole.band ? COLOR_LOOK[hole.band].map : "#ffd23f"} stroke="#111" strokeWidth={0.5 * unit} />
      {lie ? <circle cx={lie.x} cy={-lie.z} r={1.7 * unit} fill="#ff5c8a" stroke="#fff" strokeWidth={0.5 * unit} /> : null}
    </svg>
  );
}
