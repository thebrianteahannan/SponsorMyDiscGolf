import type { AceReplay } from "./aces";
import type { Avatar } from "./avatar";
import { glowMode, type GlowMode } from "./glow";
import { basketOf, distance, holeBounds, inWater, type Hole, type Point } from "./holes";
import type { Frame, Simulation, ThrowSettings, Wind } from "./physics";
import { basketClearance } from "./raisedBasket";
import { terrainHeight } from "./terrain";
import { weatherFor } from "./weather";

export type StrikeTarget = "disc" | "player";
export type Strike = { target: StrikeTarget; frame: number; lie: Point; glow?: GlowMode };
export type Lightning = Strike & { replay?: AceReplay };

/** Chance per throw during a thunderstorm. */
export const STRIKE_CHANCE = 0.03;
const PLAYER_SHARE = 0.35;

export const strikeTitle = (target: StrikeTarget) => target === "player" ? "ZAPPED!" : "STRUCK BY LIGHTNING!";
export const strikeText = (target: StrikeTarget) => target === "player"
  ? "Lightning struck you! You're fine, just a little crispy. Take that throw again."
  : "Lightning struck your disc out of the sky! No penalty; play it where it fell.";

export function parseStrike(value: unknown): Strike | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const lie = v.lie as Record<string, unknown> | undefined;
  const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 2000;
  if ((v.target !== "disc" && v.target !== "player") || !finite(v.frame) || v.frame < 0 || !lie || !finite(lie.x) || !finite(lie.z)) return null;
  return {
    target: v.target, frame: Math.floor(v.frame), lie: { x: lie.x, z: lie.z },
    ...(v.glow === "glow" || v.glow === "white" ? { glow: v.glow } : {}),
  };
}

function playable(hole: Hole, p: Point) {
  const b = holeBounds(hole);
  return p.x > b.minX + 1 && p.x < b.maxX - 1 && p.z > b.minZ + 1 && p.z < b.maxZ - 1 &&
    !hole.water.some((w) => inWater(p, w, 0.5)) &&
    distance(p, basketOf(hole)) > Math.max(2, basketClearance(hole) + 1) &&
    !hole.trees.some((t) => distance(t, p) < 1.2);
}

/** Picks a spot in the flight where lightning can hit the disc. */
function strikeFrame(hole: Hole, start: Point, sim: Simulation, rand: () => number) {
  const end = Math.min(sim.frames.length - 1, sim.chainHit?.frame ?? Infinity, sim.basketHit?.frame ?? Infinity);
  const options: number[] = [];
  for (let i = Math.ceil(0.5 / sim.dt); i < end; i++) {
    const f = sim.frames[i];
    if (f.y - terrainHeight(hole, f) < 1 || distance(start, f) < 4) continue;
    if (playable(hole, f)) options.push(i);
  }
  if (!options.length) return -1;
  return options[Math.floor(options.length * (0.25 + rand() * 0.5))];
}

export function applyStrike(hole: Hole, start: Point, sim: Simulation, strike: Strike): Simulation {
  const frame = strike.target === "player" ? 0 : Math.min(strike.frame, sim.frames.length - 1);
  const hit = sim.frames[frame];
  const frames: Frame[] = sim.frames.slice(0, frame + 1);
  const rest = strike.target === "player" ? { ...start } : { x: hit.x, z: hit.z };
  frames.push({ x: rest.x, y: terrainHeight(hole, rest) + 0.08, z: rest.z, bank: 0, nose: 0, heading: hit.heading });
  const result: Simulation = {
    frames, dt: sim.dt, outcome: "landed", rest, next: { ...rest }, treeHits: 0,
    carried: distance(start, rest), message: strikeText(strike.target),
    lightning: { ...strike, frame },
  };
  return result;
}

/** Rarely lets lightning hit the disc or the player during a thunderstorm. */
export function maybeStrike(hole: Hole, start: Point, sim: Simulation, settings: ThrowSettings, wind: Wind, avatar: Avatar | null | undefined, rand: () => number = Math.random): Simulation {
  if (weatherFor(hole.id)?.kind !== "storm" || rand() >= STRIKE_CHANCE) return sim;
  const frame = rand() < PLAYER_SHARE ? -1 : strikeFrame(hole, start, sim, rand);
  const glow = glowMode();
  const strike: Strike = { target: frame < 0 ? "player" : "disc", frame: Math.max(0, frame), lie: { x: start.x, z: start.z }, ...(glow !== "off" ? { glow } : {}) };
  const result = applyStrike(hole, start, sim, strike);
  result.lightning!.replay = { hole, settings: { ...settings }, wind: { ...wind }, avatar: avatar ?? null, lightning: strike };
  return result;
}
