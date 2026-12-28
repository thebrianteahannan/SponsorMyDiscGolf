import { FT, clamp, distance, holeLength, pointAlong, type Hole, type Point } from "./holes";
import type { Simulation } from "./physics";

export type MandoKind = "single" | "double" | "triple";
export type Mando = {
  kind: MandoKind;
  /** Fraction of the way along the hole. */
  at: number;
  /** Meters to the right of the fairway center. */
  offset: number;
  /** Gate width or spacing in meters. */
  width: number;
  /** 1 passes to the right of the first marker, -1 to the left. */
  side: 1 | -1;
};

export const MANDO_KINDS: { id: MandoKind; label: string; help: string }[] = [
  { id: "single", label: "Single mando", help: "Throw past one marker on the marked side." },
  { id: "double", label: "Double mando", help: "Throw through the gap between two markers." },
  { id: "triple", label: "Triple mando", help: "Weave past three markers in a row, staying on each marked side." },
];
export const MAX_MANDOS = 4;
export const MANDO_WIDTH = { min: 15, max: 80, default: 35 };

export type MandoMarker = Point & { side: 1 | -1 };
export type MandoGate = {
  center: Point;
  heading: number;
  markers: MandoMarker[];
  /** Allowed lateral range relative to center. */
  min: number;
  max: number;
  kind: MandoKind;
};

const right = (h: number) => ({ x: Math.cos(h), z: -Math.sin(h) });
const forward = (h: number) => ({ x: Math.sin(h), z: Math.cos(h) });
const shift = (p: Point, d: Point, n: number): Point => ({ x: p.x + d.x * n, z: p.z + d.z * n });

export function newMando(kind: MandoKind, index: number): Mando {
  return { kind, at: [0.3, 0.55, 0.15, 0.7][index % 4], offset: 0, width: MANDO_WIDTH.default * FT, side: 1 };
}

function gateAt(hole: Hole, at: number, offset: number, kind: MandoKind, marks: [number, 1 | -1][]): MandoGate {
  const len = holeLength(hole);
  const p = pointAlong(hole.path, clamp(at, Math.min(0.3, 6 / len), Math.max(0.6, 1 - 8 / len)));
  const r = right(p.heading);
  const center = shift(p, r, offset);
  let min = -Infinity, max = Infinity;
  const markers = marks.map(([lateral, side]) => {
    if (side > 0) min = Math.max(min, lateral);
    else max = Math.min(max, lateral);
    return { ...shift(center, r, lateral), side };
  });
  return { center, heading: p.heading, markers, min, max, kind };
}

export function gatesOf(hole: Hole, m: Mando): MandoGate[] {
  const half = m.width / 2;
  if (m.kind === "single") return [gateAt(hole, m.at, m.offset - m.side * half, m.kind, [[0, m.side]])];
  if (m.kind === "double") return [gateAt(hole, m.at, m.offset, m.kind, [[-half, 1], [half, -1]])];
  const gap = Math.min(0.2, clamp(m.width * 1.4, 8, 22) / holeLength(hole));
  const first = Math.max(0.05, Math.min(m.at, 1 - 8 / holeLength(hole) - 2 * gap));
  return [0, 1, 2].map((i) => {
    const side = (i % 2 ? -m.side : m.side) as 1 | -1;
    return gateAt(hole, first + i * gap, m.offset - side * half, m.kind, [[0, side]]);
  });
}

const cache = new WeakMap<Hole, MandoGate[]>();
export function mandoGates(hole: Hole): MandoGate[] {
  if (!hole.mandos?.length) return [];
  let gates = cache.get(hole);
  if (!gates) {
    gates = hole.mandos.flatMap((m) => gatesOf(hole, m));
    cache.set(hole, gates);
  }
  return gates;
}

/** A point safely inside the gate. */
export function gateTarget(g: MandoGate, width = 4): Point {
  const lateral = Number.isFinite(g.min) && Number.isFinite(g.max) ? (g.min + g.max) / 2
    : Number.isFinite(g.min) ? g.min + width : g.max - width;
  return shift(g.center, right(g.heading), lateral);
}

export const along = (g: MandoGate, p: Point) => { const f = forward(g.heading); return (p.x - g.center.x) * f.x + (p.z - g.center.z) * f.z; };
export const lateral = (g: MandoGate, p: Point) => { const r = right(g.heading); return (p.x - g.center.x) * r.x + (p.z - g.center.z) * r.z; };

export function nextGate(hole: Hole, lie: Point) {
  return mandoGates(hole).filter((g) => along(g, lie) < 0).sort((a, b) => distance(lie, a.center) - distance(lie, b.center))[0];
}

export function checkMandos(hole: Hole, start: Point, sim: Simulation): Simulation {
  const gates = mandoGates(hole);
  if (!gates.length) return sim;
  let miss: { index: number; gate: MandoGate } | null = null;
  for (const g of gates) {
    if (along(g, start) >= 0) continue;
    const frames = sim.frames;
    for (let i = 1; i < frames.length && (!miss || i < miss.index); i++) {
      const a = along(g, frames[i - 1]), b = along(g, frames[i]);
      if (a < 0 && b >= 0) {
        const t = a / (a - b);
        const p = { x: frames[i - 1].x + (frames[i].x - frames[i - 1].x) * t, z: frames[i - 1].z + (frames[i].z - frames[i - 1].z) * t };
        const l = lateral(g, p);
        if (l <= g.min + 0.2 || l >= g.max - 0.2) miss = { index: i, gate: g };
        break;
      }
    }
  }
  if (!miss) return sim;
  const frames = sim.frames.slice(0, miss.index + 1);
  const last = frames[frames.length - 1];
  for (let i = 0; i < Math.round(0.6 / sim.dt); i++) frames.push(last);
  const label = MANDO_KINDS.find((k) => k.id === miss!.gate.kind)!.label.toLowerCase();
  return {
    frames, dt: sim.dt, outcome: "ob", rest: { x: last.x, z: last.z }, next: { ...start },
    treeHits: sim.treeHits, carried: distance(start, last), mando: true,
    message: `Missed the ${label}. One penalty stroke; throw again from your previous lie.`,
  };
}

/** Clears trees out of the mando corridor. */
export function clearMandoTrees(hole: Hole): Hole {
  const gates = mandoGates(hole);
  if (!gates.length) return hole;
  const trees = hole.trees.filter((t) => !gates.some((g) => {
    if (g.markers.some((m) => distance(m, t) < 2)) return true;
    const l = lateral(g, t);
    const lo = Number.isFinite(g.min) ? g.min - 1 : g.max - 8;
    const hi = Number.isFinite(g.max) ? g.max + 1 : g.min + 8;
    return Math.abs(along(g, t)) < 6 && l > lo && l < hi;
  }));
  return trees.length === hole.trees.length ? hole : { ...hole, trees };
}

/** Finds the along-path fraction and lateral offset for a map point. */
export function mandoPlacement(hole: Hole, p: Point) {
  let best = { at: 0.35, offset: 0, d: Infinity };
  for (let i = 5; i <= 95; i++) {
    const q = pointAlong(hole.path, i / 100);
    const r = right(q.heading), f = forward(q.heading);
    const dx = p.x - q.x, dz = p.z - q.z;
    const d = Math.abs(dx * f.x + dz * f.z) + distance(p, q) * 0.01;
    if (d < best.d) best = { at: i / 100, offset: clamp(Math.round(dx * r.x + dz * r.z), -20, 20), d };
  }
  return { at: best.at, offset: best.offset };
}

export function parseMandos(v: unknown): Mando[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const num = (n: unknown, lo: number, hi: number): n is number => typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi;
  const out = v.slice(0, MAX_MANDOS).flatMap((m): Mando[] => {
    if (!m || typeof m !== "object") return [];
    const { kind, at, offset, width, side } = m as Record<string, unknown>;
    if (!MANDO_KINDS.some((k) => k.id === kind) || !num(at, 0.05, 0.95) || !num(offset, -20, 20) ||
      !num(width, MANDO_WIDTH.min * FT - 0.01, MANDO_WIDTH.max * FT + 0.01)) return [];
    return [{ kind: kind as MandoKind, at, offset, width, side: side === -1 ? -1 : 1 }];
  });
  return out.length ? out : undefined;
}
