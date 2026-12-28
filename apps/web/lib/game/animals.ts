import type { AceReplay } from "./aces";
import type { Avatar } from "./avatar";
import { basketOf, distance, holeBounds, inWater, type Hole, type Point } from "./holes";
import type { Frame, Simulation, ThrowSettings, Wind } from "./physics";
import { basketClearance } from "./raisedBasket";
import { terrainHeight } from "./terrain";

export type AnimalKind = "bird" | "squirrel";
export type AnimalHit = { kind: AnimalKind; index: number; frame: number; lie: Point; rest: Point; heading: number };
export type AnimalStrike = AnimalHit & { replay?: AceReplay };

export const animalIcon = (kind: AnimalKind) => kind === "bird" ? "🐦" : "🐿️";
export const animalTitle = (kind: AnimalKind) => kind === "bird" ? "BIRD BONK!" : "SQUIRREL BONK!";
export const animalText = (kind: AnimalKind) => kind === "bird"
  ? "You bonked a bird! It's a little dazed but fine. Play your disc where it dropped."
  : "You bonked a squirrel! It's a little dazed but fine. Play your disc where it dropped.";

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 2000;
function point(v: unknown): Point | null {
  const p = v as Record<string, unknown> | undefined;
  return p && finite(p.x) && finite(p.z) ? { x: p.x, z: p.z } : null;
}

export function parseAnimalHit(value: unknown): AnimalHit | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const lie = point(v.lie), rest = point(v.rest);
  if ((v.kind !== "bird" && v.kind !== "squirrel") || !lie || !rest || !finite(v.frame) || v.frame < 1 || !finite(v.index) || v.index < 0 || v.index > 20 || !finite(v.heading)) return null;
  return { kind: v.kind, index: Math.floor(v.index), frame: Math.floor(v.frame), lie, rest, heading: v.heading };
}

export function dropSpot(hole: Hole, p: Point): Point | null {
  const b = holeBounds(hole);
  const ok = (q: Point) => q.x > b.minX + 1 && q.x < b.maxX - 1 && q.z > b.minZ + 1 && q.z < b.maxZ - 1 &&
    !hole.water.some((w) => inWater(q, w, 0.5)) &&
    distance(q, basketOf(hole)) > Math.max(2, basketClearance(hole) + 1) &&
    !hole.trees.some((t) => distance(t, q) < 1);
  for (const r of [0, 1, 2, 3]) {
    for (let i = 0; i < (r ? 12 : 1); i++) {
      const q = { x: p.x + Math.cos(i / 12 * Math.PI * 2) * r, z: p.z + Math.sin(i / 12 * Math.PI * 2) * r };
      if (ok(q)) return q;
    }
  }
  return null;
}

export function applyAnimalHit(hole: Hole, start: Point, sim: Simulation, hit: AnimalHit): Simulation {
  const frame = Math.min(hit.frame, sim.frames.length - 1);
  const at = sim.frames[frame];
  const frames: Frame[] = sim.frames.slice(0, frame + 1);
  frames.push({ x: hit.rest.x, y: terrainHeight(hole, hit.rest) + 0.08, z: hit.rest.z, bank: 0, nose: 0, heading: at.heading });
  return {
    frames, dt: sim.dt, outcome: "landed", rest: { ...hit.rest }, next: { ...hit.rest }, treeHits: 0,
    carried: distance(start, hit.rest), message: animalText(hit.kind), animal: { ...hit, frame },
  };
}

type Detector = (sim: Simulation, settings: ThrowSettings) => Omit<AnimalHit, "lie" | "rest"> | null;
const detectors = new WeakMap<HTMLCanvasElement, Detector>();
export function registerAnimals(canvas: HTMLCanvasElement, detector: Detector) {
  detectors.set(canvas, detector);
  return () => { detectors.delete(canvas); };
}

/** Stops the throw where the disc meets a bird or squirrel. */
export function hitAnimal(canvas: HTMLCanvasElement | null, hole: Hole, start: Point, sim: Simulation, settings: ThrowSettings, wind: Wind, avatar: Avatar | null | undefined): Simulation {
  const found = canvas && !sim.lightning ? detectors.get(canvas)?.(sim, settings) : null;
  if (!found) return sim;
  const rest = dropSpot(hole, sim.frames[found.frame]);
  if (!rest) return sim;
  const hit: AnimalHit = { ...found, lie: { x: start.x, z: start.z }, rest };
  const result = applyAnimalHit(hole, start, sim, hit);
  result.animal!.replay = { hole, settings: { ...settings }, wind: { ...wind }, avatar: avatar ?? null, animal: hit };
  return result;
}
