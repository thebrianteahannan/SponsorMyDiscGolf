import { isTreeType, parseTerrain } from "./terrain";
import { parseRaisedBasket, type RaisedBasket } from "./raisedBasket";
import { parseMandos, type Mando } from "./mandos";

export const FT = 0.3048;
export const MPH = 0.44704;
export const BASKET_SCALE = 1.5;
/** Scale that gives the 0.54-wide game disc a real 21 cm diameter beside the basket. */
export const BASKET_DISC_SCALE = 0.212 * BASKET_SCALE / 0.54;

export type Point = { x: number; z: number };
export type TreeType = "deciduous" | "pine" | "birch" | "oak" | "willow" | "overhanging";
export type Tree = { x: number; z: number; scale: number; pine: boolean; kind?: TreeType; clearance?: number };
export type Mound = { x: number; z: number; height: number; radius: number };
export type Terrain = { elevation: number; undulation: number; mounds?: Mound[] };
export type Water = { x: number; z: number; rx: number; rz: number; rotation: number };
export type Density = "open" | "scattered" | "wooded" | "dense";
export type PinColor = "blue" | "yellow" | "red" | "white" | "orange";
export type BasketStyle = "classic" | "park" | "tour";
export type LayoutTee = Point & { color: PinColor };
export type LayoutPin = Point & { color: PinColor; style?: BasketStyle };

export type Hole = {
  id: string;
  name: string;
  par: number;
  /** Tee first, basket last. Meters; x is right and z is forward from the tee. */
  path: Point[];
  fairwayWidth: number;
  trees: Tree[];
  water: Water[];
  note?: string;
  terrain?: Terrain;
  canopy?: { height: number };
  forest?: TreeType | "mixed";
  raisedBasket?: RaisedBasket;
  mandos?: Mando[];
  tees?: LayoutTee[];
  pins?: LayoutPin[];
  style?: BasketStyle;
  band?: PinColor;
};

export type GameCourse = {
  id: string;
  name: string;
  location: string;
  holes: Hole[];
  createdAt: string;
};

export type CourseInfo = {
  id: string;
  name: string;
  location: string;
  lat: number;
  lon: number;
};

export type HoleSettings = {
  name: string;
  distance: number;
  par: number;
  dogleg: number;
  fairwayWidth: number;
  density: Density;
  water: boolean;
  seed: number;
  forest?: TreeType | "mixed";
};

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const headingTo = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z);
export const teeOf = (h: Hole) => h.path[0];
export const basketOf = (h: Hole) => h.path[h.path.length - 1];
export const feet = (m: number) => Math.round(m / FT);

export function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function randomGenerator(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = dx * dx + dz * dz;
  const t = len ? clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / len, 0, 1) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

export function pathDistance(p: Point, path: Point[]) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) best = Math.min(best, segmentDistance(p, path[i - 1], path[i]));
  return best;
}

export function holeLength(h: Pick<Hole, "path">) {
  let total = 0;
  for (let i = 1; i < h.path.length; i++) total += distance(h.path[i - 1], h.path[i]);
  return total;
}

export function inWater(p: Point, w: Water, margin = 0) {
  const dx = p.x - w.x;
  const dz = p.z - w.z;
  const c = Math.cos(w.rotation);
  const s = Math.sin(w.rotation);
  const x = dx * c - dz * s;
  const z = dx * s + dz * c;
  return (x / (w.rx + margin)) ** 2 + (z / (w.rz + margin)) ** 2 <= 1;
}

export function holeBounds(h: Hole) {
  const spots = [...h.path, ...(h.tees ?? []), ...(h.pins ?? [])];
  const xs = spots.map((p) => p.x);
  const zs = spots.map((p) => p.z);
  return {
    minX: Math.min(...xs) - 45,
    maxX: Math.max(...xs) + 45,
    minZ: Math.min(...zs) - 30,
    maxZ: Math.max(...zs) + 35,
  };
}

export function suggestedPar(distanceFt: number) {
  return distanceFt > 650 ? 5 : distanceFt > 400 ? 4 : 3;
}

export function pointAlong(path: Point[], fraction: number) {
  let remaining = holeLength({ path }) * fraction;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const len = distance(a, b);
    if (remaining <= len || i === path.length - 1) {
      const t = len ? clamp(remaining / len, 0, 1) : 0;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: headingTo(a, b) };
    }
    remaining -= len;
  }
  return { ...path[0], heading: 0 };
}

export function populateHole(
  base: Pick<Hole, "id" | "name" | "par" | "path" | "fairwayWidth" | "note">,
  density: Density,
  addWater: boolean,
  seed: number,
  extraTrees: Tree[] = [],
  extraWater: Water[] = [],
): Hole {
  const rand = randomGenerator(seed);
  const tee = base.path[0];
  const basket = base.path[base.path.length - 1];
  const safe = (p: Point) => distance(p, tee) > 5 && distance(p, basket) > 4;
  const water = extraWater.filter((w) => !inWater(tee, w, 2) && !inWater(basket, w, 2));
  if (addWater) {
    const p = pointAlong(base.path, 0.45 + rand() * 0.25);
    const side = rand() < 0.5 ? -1 : 1;
    const large = rand() < 0.7 || holeLength(base) > 120;
    const rx = large ? 16 + rand() * 10 : 6 + rand() * 3;
    const rz = large ? 22 + rand() * 12 : 10 + rand() * 6;
    const offset = side * (base.fairwayWidth / 2 + (large ? rx * 0.45 : 3));
    const w: Water = {
      x: p.x + Math.cos(p.heading) * offset,
      z: p.z - Math.sin(p.heading) * offset,
      rx, rz,
      rotation: -p.heading,
    };
    if (!inWater(tee, w, 2) && !inWater(basket, w, 2)) water.push(w);
  }
  const b = holeBounds({ ...base, trees: [], water: [] });
  const area = (b.maxX - b.minX) * (b.maxZ - b.minZ);
  const perArea = density === "open" ? 0.0045 : density === "scattered" ? 0.009 : density === "dense" ? 0.032 : 0.016;
  const target = Math.min(density === "dense" ? 500 : 260, Math.round(area * perArea));
  const trees = extraTrees.filter(safe).slice(0, 300);
  for (let attempt = 0; attempt < target * 5 && trees.length < target + Math.min(extraTrees.length, 60); attempt++) {
    const p = { x: b.minX + rand() * (b.maxX - b.minX), z: b.minZ + rand() * (b.maxZ - b.minZ) };
    const scale = 1.25 + rand() * 1.15;
    const pine = rand() < 0.3;
    if (!safe(p) || water.some((w) => inWater(p, w, 1.5))) continue;
    const d = pathDistance(p, base.path);
    const edge = base.fairwayWidth / 2;
    if (density === "dense") {
      // Leave a narrow, winding corridor through the woods.
      const corridor = 3 + Math.sin(p.z * 0.08) * 0.5;
      if (d < corridor) continue;
      if (d < edge && rand() < 0.35) continue;
    } else if (d < edge && !(density === "wooded" && d > edge * 0.45 && rand() < 0.18)) continue;
    if (trees.some((t) => distance(t, p) < (density === "dense" ? 2.4 : 3.2))) continue;
    trees.push({ x: round(p.x), z: round(p.z), scale: round(scale), pine });
    if (trees.length >= (density === "dense" ? 500 : 300)) break;
  }
  return { ...base, trees, water };
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}

export function createHole(id: string, s: HoleSettings): Hole {
  const length = s.distance * FT;
  let path: Point[];
  if (Math.abs(s.dogleg) < 1) {
    path = [{ x: 0, z: 0 }, { x: 0, z: length }];
  } else {
    const first = length * 0.58;
    const second = length - first;
    const angle = (s.dogleg * Math.PI) / 180;
    path = [
      { x: 0, z: 0 },
      { x: 0, z: first },
      { x: Math.sin(angle) * second, z: first + Math.cos(angle) * second },
    ];
  }
  const hole = populateHole(
    { id, name: s.name.trim() || "Custom hole", par: s.par, path, fairwayWidth: s.fairwayWidth * FT },
    s.density,
    s.water,
    s.seed,
  );
  if (!s.forest) return hole;
  const mixed: TreeType[] = ["deciduous", "pine", "birch", "oak", "willow", "deciduous"];
  return {
    ...hole,
    forest: s.forest,
    trees: hole.trees.map((t, i) => {
      const kind = s.forest === "mixed" ? mixed[(i * 7 + Math.floor(t.scale * 10)) % mixed.length] : s.forest!;
      return { ...t, kind, pine: kind === "pine" };
    }),
  };
}

export const DEFAULT_SETTINGS: HoleSettings = {
  name: "My hole",
  distance: 300,
  par: 3,
  dogleg: 0,
  fairwayWidth: 65,
  density: "scattered",
  water: false,
  seed: 42,
};

export const STARTER_HOLE: Hole = createHole("starter-1", {
  name: "Pine Ridge",
  distance: 310,
  par: 3,
  dogleg: 20,
  fairwayWidth: 70,
  density: "scattered",
  water: true,
  seed: 2026,
});

function obj(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

function num(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
}

const PIN_COLORS: PinColor[] = ["blue", "yellow", "red", "white", "orange"];
const isPinColor = (v: unknown): v is PinColor => typeof v === "string" && PIN_COLORS.includes(v as PinColor);
const isBasketStyle = (v: unknown): v is BasketStyle => v === "classic" || v === "park" || v === "tour";

function parseSpots<T extends LayoutTee>(v: unknown, pin: boolean): T[] | undefined {
  if (!Array.isArray(v) || v.length < 1 || v.length > 8) return undefined;
  const spots: T[] = [];
  for (const item of v) {
    if (!obj(item) || !num(item.x, -1000, 1000) || !num(item.z, -1000, 1000) || !isPinColor(item.color)) return undefined;
    spots.push({
      x: item.x, z: item.z, color: item.color,
      ...(pin && isBasketStyle(item.style) ? { style: item.style } : {}),
    } as T);
  }
  return spots;
}

/** Validate holes saved in the browser. */
export function parseHole(v: unknown): Hole | null {
  if (!obj(v) || typeof v.id !== "string" || typeof v.name !== "string") return null;
  if (!num(v.par, 2, 6) || !Number.isInteger(v.par) || !num(v.fairwayWidth, 5, 60)) return null;
  if (!Array.isArray(v.path) || v.path.length < 2 || v.path.length > 20) return null;
  if (!Array.isArray(v.trees) || v.trees.length > 700 || !Array.isArray(v.water) || v.water.length > 30) return null;
  const path: Point[] = [];
  for (const p of v.path) {
    if (!obj(p) || !num(p.x, -1000, 1000) || !num(p.z, -1000, 1000)) return null;
    path.push({ x: p.x, z: p.z });
  }
  if (distance(path[0], path[path.length - 1]) < 10) return null;
  const trees: Tree[] = [];
  for (const t of v.trees) {
    if (!obj(t) || !num(t.x, -1000, 1000) || !num(t.z, -1000, 1000) || !num(t.scale, 0.3, 4)) return null;
    trees.push({
      x: t.x, z: t.z, scale: t.scale, pine: t.pine === true,
      ...(isTreeType(t.kind) ? { kind: t.kind } : {}),
      ...(num(t.clearance, 1, 8) ? { clearance: t.clearance } : {}),
    });
  }
  const water: Water[] = [];
  for (const w of v.water) {
    if (!obj(w) || !num(w.x, -1000, 1000) || !num(w.z, -1000, 1000) || !num(w.rx, 0.5, 200) || !num(w.rz, 0.5, 200) || !num(w.rotation, -100, 100)) return null;
    water.push({ x: w.x, z: w.z, rx: w.rx, rz: w.rz, rotation: w.rotation });
  }
  return {
    id: v.id.slice(0, 100),
    name: v.name.slice(0, 100),
    par: v.par,
    path,
    fairwayWidth: v.fairwayWidth,
    trees,
    water,
    ...(typeof v.note === "string" ? { note: v.note.slice(0, 300) } : {}),
    ...(parseTerrain(v.terrain) ? { terrain: parseTerrain(v.terrain) } : {}),
    ...(obj(v.canopy) && num(v.canopy.height, 1.5, 8) ? { canopy: { height: v.canopy.height } } : {}),
    ...(v.forest === "mixed" || isTreeType(v.forest) ? { forest: v.forest } : {}),
    ...(parseRaisedBasket(v.raisedBasket) ? { raisedBasket: parseRaisedBasket(v.raisedBasket) } : {}),
    ...(parseMandos(v.mandos) ? { mandos: parseMandos(v.mandos) } : {}),
    ...(parseSpots<LayoutTee>(v.tees, false) ? { tees: parseSpots<LayoutTee>(v.tees, false) } : {}),
    ...(parseSpots<LayoutPin>(v.pins, true) ? { pins: parseSpots<LayoutPin>(v.pins, true) } : {}),
    ...(isBasketStyle(v.style) ? { style: v.style } : {}),
    ...(isPinColor(v.band) ? { band: v.band } : {}),
  };
}

export function formatRelative(diff: number) {
  return diff === 0 ? "E" : diff > 0 ? `+${diff}` : String(diff);
}

export function scoreName(strokes: number, par: number) {
  if (strokes === 1) return "Ace!";
  const diff = strokes - par;
  if (diff <= -3) return "Albatross";
  if (diff === -2) return "Eagle";
  if (diff === -1) return "Birdie";
  if (diff === 0) return "Par";
  if (diff === 1) return "Bogey";
  if (diff === 2) return "Double bogey";
  return `${diff} over par`;
}

export function scaledMove(dx: number, dz: number, aim: number, scale = 1): [number, number] {
  if (scale === 1) return [dx, dz];
  const sin = Math.sin(aim), cos = Math.cos(aim);
  const forward = (dx * sin + dz * cos) * scale;
  const lateral = (dx * cos - dz * sin) * (scale > 1 ? Math.sqrt(scale) : scale);
  return [forward * sin + lateral * cos, forward * cos - lateral * sin];
}
