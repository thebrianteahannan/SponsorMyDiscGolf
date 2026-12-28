import { BASKET_DISC_SCALE, BASKET_SCALE, FT, MPH, basketOf, clamp, distance, headingTo, type Hole, type Point } from "./holes";
import type { Frame, Simulation, ThrowSettings, Wind } from "./physics";
import { terrainHeight } from "./terrain";
import { basketLift } from "./raisedBasket";

const RAD = Math.PI / 180;
const S = BASKET_SCALE;
const DISC_R = 0.27 * BASKET_DISC_SCALE;
const CALM: Wind = { x: 0, z: 0 };

export type ChainHit = { frame: number; heading: number; lateral: number; strength: number };

/** Headwind component in m/s; negative for a tailwind. */
export function headwind(wind: Wind | undefined, heading: number) {
  const w = wind ?? CALM;
  return -(w.x * Math.sin(heading) + w.z * Math.cos(heading));
}

/** -1 for a strong tailwind, 1 for a strong headwind. */
export function windLift(wind: Wind | undefined, heading: number) {
  return clamp(headwind(wind, heading) / (12 * MPH), -1, 1);
}

/** Vertical acceleration added to free flight by head and tail winds. */
export function windLiftForce(wind: Wind, vx: number, vz: number) {
  const speed = Math.hypot(vx, vz);
  if (speed < 0.5) return 0;
  return clamp(-(wind.x * vx + wind.z * vz) / speed, -6, 6) * 0.02;
}

/** Extra arc height for guided flights. */
export function windArc(wind: Wind | undefined, heading: number, d: number) {
  return windLift(wind, heading) * Math.min(0.6, 0.08 + d * 0.02);
}

/** -1 fully nose down, 0 neutral, 1 fully nose up. */
export function noseTilt(settings: ThrowSettings) {
  const n = settings.nose - 2;
  return clamp(n < 0 ? n / 12 : n / 13, -1, 1);
}

function variation(start: Point, settings: ThrowSettings, salt: number) {
  const v = Math.sin(start.x * 12.9898 + start.z * 78.233 + settings.aim * 0.37 + settings.velocity * 1.13 + salt) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

/** Where a made putt meets the chains, relative to the basket. */
export function puttImpact(hole: Hole, start: Point, settings: ThrowSettings, wind?: Wind) {
  const basket = basketOf(hole);
  const d = distance(start, basket);
  const heading = headingTo(start, basket);
  const aim = settings.aim * RAD;
  const error = Math.atan2(Math.sin(aim - heading), Math.cos(aim - heading));
  const w = wind ?? CALM;
  const cross = w.x * Math.cos(heading) - w.z * Math.sin(heading);
  const hand = settings.style === "backhand" ? 1 : -1;
  const lateral = clamp(
    Math.tan(clamp(error, -0.5, 0.5)) * d * 0.8
      + cross * 0.015
      + settings.hyzer * hand * 0.004
      + variation(start, settings, 1) * 0.1,
    -0.3, 0.3,
  );
  const lift = windLift(w, heading);
  const tilt = noseTilt(settings);
  const reference = d > 10 ? clamp(12 + d * 0.65, 15, 50) : Math.max(3, d / FT * 1.1);
  const power = clamp(settings.velocity / reference - 1, -0.5, 0.5);
  const height = clamp(
    0.95 + clamp(settings.launch - 3, -13, 27) * 0.006 + power * 0.12 + lift * 0.07 + tilt * 0.08
      + variation(start, settings, 2) * 0.05,
    0.78, 1.1,
  ) * S;
  // The chains narrow toward the pole, and the disc's leading edge meets them first.
  const chainR = chainRadius(height);
  const back = Math.sqrt(Math.max(0, chainR * chainR - lateral * lateral)) + DISC_R * 0.85;
  const dx = Math.sin(heading), dz = Math.cos(heading);
  return {
    x: basket.x - dx * back + dz * lateral,
    y: height,
    z: basket.z - dz * back - dx * lateral,
    lateral,
  };
}

function chainRadius(height: number) {
  const u = clamp((height / S - 0.64) / 0.5, 0, 1);
  return (0.075 + 0.243 * Math.sqrt(u)) * S;
}

const ease = (u: number) => u * u * (3 - 2 * u);
const mix = (a: number, b: number, u: number) => a + (b - a) * u;

/**
 * Frames for a disc striking the chains and falling into the tray.
 * The motion depends on where the disc hits and on its nose angle.
 */
export function chainCatchFrames(
  hole: Hole, entry: Frame, settings: ThrowSettings, dt: number, wind?: Wind,
): Frame[] {
  const basket = basketOf(hole);
  const base = terrainHeight(hole, basket) + basketLift(hole);
  const heading = entry.heading;
  const dx = Math.sin(heading), dz = Math.cos(heading);
  const rx = entry.x - basket.x, rz = entry.z - basket.z;
  const back0 = -(rx * dx + rz * dz);
  const lat0 = rx * dz - rz * dx;
  const h0 = entry.y - base;
  const at = (back: number, lat: number) => ({
    x: basket.x - dx * back + dz * lat,
    z: basket.z - dz * back - dx * lat,
  });

  const side = clamp(lat0 / 0.3, -1, 1);
  const off = Math.abs(side);
  const high = clamp((h0 / S - 0.95) / 0.15, -1, 1);
  const tilt = noseTilt(settings);
  const up = Math.max(0, tilt), down = Math.max(0, -tilt);
  const lift = windLift(wind, heading);
  const speed = clamp(settings.velocity / 30, 0.3, 1.5);

  // Center hits sink deep into the chains; edge hits glance around the outside.
  const depth = (0.3 - off * 0.16 + down * 0.08 - up * 0.06) * (0.8 + speed * 0.25);
  const back1 = Math.max(DISC_R * 0.4, back0 - depth);
  const lat1 = lat0 - side * 0.06 * off;
  const h1 = h0 + up * 0.12 - down * 0.05 + lift * 0.03 + Math.max(0, high) * 0.02;

  // Nose-up discs flare back; nose-down discs pitch forward into the chains.
  const nose1 = entry.nose + up * 0.45 - down * 0.35 + (1 - Math.abs(tilt)) * 0.12;
  const bank1 = entry.bank - side * 0.5 * off;

  const catchTime = 0.16 + up * 0.1 - down * 0.05 + off * 0.04;
  const hangTime = 0.04 + up * 0.12 + Math.max(0, high) * 0.06;
  const restH = 0.565 * S;
  const fall = Math.max(0.1, h1 - restH);
  const fallTime = Math.sqrt(2 * fall / 9.81) * (1.15 + up * 0.35 - down * 0.2 + off * 0.15);

  // Settle off the pole, toward the side that was struck.
  const restAngle = side * 1.1 + (1 - off) * 0.35;
  const restR = DISC_R + 0.06 * S;
  const restLat = Math.sin(restAngle) * restR;
  const restBack = Math.cos(restAngle) * restR;
  const restNose = 0.1 + up * 0.06;
  const restBank = -side * 0.12;

  const frames: Frame[] = [];
  const push = (back: number, lat: number, h: number, bank: number, nose: number, turn: number) => {
    frames.push({ ...at(back, lat), y: base + h, bank, nose, heading: heading + turn });
  };

  const catchCount = Math.max(2, Math.round(catchTime / dt));
  for (let i = 1; i <= catchCount; i++) {
    const u = i / catchCount;
    const p = 1 - (1 - u) * (1 - u);
    push(mix(back0, back1, p), mix(lat0, lat1, p), mix(h0, h1, p),
      mix(entry.bank, bank1, p), mix(entry.nose, nose1, p), side * 0.25 * p);
  }

  const hangCount = Math.round(hangTime / dt);
  for (let i = 1; i <= hangCount; i++) {
    const u = i / hangCount;
    push(back1 + 0.03 * u, lat1, h1 - 0.02 * u, bank1, nose1 + Math.sin(u * Math.PI) * 0.05, side * 0.25);
  }

  const fallCount = Math.max(3, Math.round(fallTime / dt));
  for (let i = 1; i <= fallCount; i++) {
    const u = i / fallCount;
    const drop = u * u;
    const slide = ease(u);
    // Edge hits swing around the chains on the way down.
    const swing = -Math.sin(Math.PI * u) * side * 0.06;
    const wobble = Math.sin(u * Math.PI * 2) * 0.08 * (1 - u);
    const fallNose = down > 0 ? mix(nose1, -0.35 * down - 0.1, Math.sin(Math.PI * Math.min(1, u * 1.4))) : nose1;
    push(
      mix(back1 + 0.03, restBack, slide),
      mix(lat1, restLat, slide) + swing,
      mix(h1 - 0.02, restH, drop),
      mix(bank1, restBank, slide) + wobble,
      mix(fallNose, restNose, ease(clamp((u - 0.4) / 0.6, 0, 1))),
      side * 0.25 * (1 - slide * 0.5),
    );
  }

  const settle = Math.max(2, Math.round(0.18 / dt));
  for (let i = 1; i <= settle; i++) {
    const u = i / settle;
    push(restBack, restLat, restH + 0.04 * Math.sin(Math.PI * u), restBank, restNose, side * 0.125);
  }
  return frames;
}

export function chainHitFor(hole: Hole, entry: Frame, frame: number, settings: ThrowSettings): ChainHit {
  const basket = basketOf(hole);
  const dx = Math.sin(entry.heading), dz = Math.cos(entry.heading);
  const lateral = (entry.x - basket.x) * dz - (entry.z - basket.z) * dx;
  return { frame, heading: entry.heading, lateral, strength: clamp(settings.velocity / 25, 0.4, 1.3) };
}

/** Replace the final snap into the basket with a chain catch for non-putt makes. */
export function withChainCatch(hole: Hole, start: Point, settings: ThrowSettings, sim: Simulation, wind: Wind): Simulation {
  if (sim.outcome !== "holed" || sim.chainHit || sim.frames.length < 2) return sim;
  const basket = basketOf(hole);
  const base = terrainHeight(hole, basket) + basketLift(hole);
  const frames = sim.frames.slice(0, -1);
  const last = frames[frames.length - 1];
  const heading = last.heading;
  const dx = Math.sin(heading), dz = Math.cos(heading);
  const lateral = clamp((last.x - basket.x) * dz - (last.z - basket.z) * dx, -0.3, 0.3);
  const impact = puttImpact(hole, start, settings, wind);
  // Guided upshots aim at the center, so give them the same spread as putts.
  const guided = distance(last, basket) < 0.5 && Math.abs(lateral) < 0.02;
  const lat = guided ? impact.lateral : lateral;
  const height = guided ? impact.y : clamp(last.y - base, 0.78 * S, 1.1 * S);
  const chainR = chainRadius(height);
  const back = Math.sqrt(Math.max(0, chainR * chainR - lat * lat)) + DISC_R * 0.85;
  const target = { x: basket.x - dx * back + dz * lat, y: base + height, z: basket.z - dz * back - dx * lat };

  // Trim frames that already passed the contact point, then ease the approach onto it.
  let end = frames.length - 1;
  while (end > 1 && -((frames[end].x - basket.x) * dx + (frames[end].z - basket.z) * dz) < back) end--;
  const kept = frames.slice(0, end + 1);
  if (kept.length < 2) kept.push({ ...target, bank: last.bank, nose: last.nose, heading });
  const tail = kept[kept.length - 1];
  const ox = target.x - tail.x, oy = target.y - tail.y, oz = target.z - tail.z;
  const blend = Math.min(kept.length - 1, 12);
  for (let i = 0; i <= blend; i++) {
    const k = kept.length - 1 - blend + i;
    const u = blend ? ease(i / blend) : 1;
    const f = kept[k];
    kept[k] = { ...f, x: f.x + ox * u, y: f.y + oy * u, z: f.z + oz * u };
  }
  const entry = kept[kept.length - 1];
  const chainHit = chainHitFor(hole, entry, kept.length - 1, settings);
  kept.push(...chainCatchFrames(hole, entry, settings, sim.dt, wind));
  return { ...sim, frames: kept, chainHit };
}
