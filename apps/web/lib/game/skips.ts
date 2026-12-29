import {
  FT, basketOf, clamp, distance, headingTo, holeBounds, inWater, pathDistance,
  type Hole, type Point,
} from "./holes";
import { DISCS, flightFor, type Frame, type Outcome, type Simulation, type ThrowSettings } from "./physics";
import { hasTerrain, hitsCeiling, terrainHeight } from "./terrain";
import { treeShape } from "./treeCollision";
import { courseDressing, hitsBrush, surfaceAt } from "./courseDressing";
import { basketClearance, basketFootprint } from "./raisedBasket";
import { hitSponsorSign } from "./sponsorSigns";

export function skipLanding(hole: Hole, start: Point, settings: ThrowSettings, sim: Simulation): Simulation {
  if (!hasTerrain(hole)) return skip(hole, start, settings, sim);
  const flat = { ...sim, frames: sim.frames.map((f) => ({ ...f, y: f.y - terrainHeight(hole, f) })) };
  const result = skip(hole, start, settings, flat);
  if (result === flat) return sim;
  return { ...result, frames: result.frames.map((f) => ({ ...f, y: f.y + terrainHeight(hole, f) })) };
}

function skip(hole: Hole, start: Point, settings: ThrowSettings, sim: Simulation): Simulation {
  if (sim.outcome === "holed") return sim;
  const landing = sim.frames.findIndex((f, i) => i > 0 && f.y <= 0.04);
  if (landing < 0) return sim;
  const first = sim.frames[landing];
  const wet = (p: Point) => hole.water.some((w) => inWater(p, w));
  if (wet(first)) return sim;

  const frames: Frame[] = sim.frames.slice(0, landing + 1);
  const dt = sim.dt;
  // Use the last airborne frames to recover the speed before ground contact.
  const end = landing - 1;
  const begin = Math.max(0, end - 1);
  let impactSpeed = begin < end ? distance(sim.frames[begin], sim.frames[end]) / dt : settings.velocity * 0.44704;
  let descent = begin < end ? Math.abs(sim.frames[end].y - sim.frames[begin].y) / dt : 3;
  if (landing === 1) {
    impactSpeed = distance(sim.frames[0], first) / dt;
    descent = Math.abs(first.y - sim.frames[0].y) / dt;
  }

  const disc = DISCS.find((d) => d.id === settings.discId) ?? DISCS[0];
  const flight = flightFor(disc, settings.stability);
  const hand = settings.style === "backhand" ? 1 : -1;
  const basket = basketOf(hole);
  const bounds = holeBounds(hole);
  let { x, z, heading } = first;
  let bank = first.bank;
  let speed = impactSpeed * clamp(0.65 + disc.flight.speed * 0.012, 0.65, 0.82);
  let vy = clamp(2.6 + descent * 0.12, 2.8, 3.8);
  let y = 0.04;
  let outcome: Outcome = "landed";
  let treeHits = sim.treeHits;
  let signHit = sim.message.includes("sponsor sign");
  let bounces = 1;
  let skipped = 0;
  const fairway = (p: Point) => pathDistance(p, hole.path) <= hole.fairwayWidth / 2;
  if (!fairway(first)) speed *= 0.75;
  heading -= hand * (0.12 + flight.fade * 0.035);

  for (let i = 0; i < 90 && speed > 0.15; i++) {
    const nx = x + Math.sin(heading) * speed * dt;
    const nz = z + Math.cos(heading) * speed * dt;
    const ny = y + vy * dt - 0.5 * 9.81 * dt * dt;
    vy -= 9.81 * dt;
    const tree = hole.trees.some((tr) => {
      const shape = treeShape(tr.scale, tr.pine, tr);
      return Math.hypot(nx - tr.x, nz - tr.z) < shape.trunk + 0.08 && ny < shape.canopyY;
    });
    if (tree || hitsBrush(hole, { x: nx, y: ny + terrainHeight(hole, { x: nx, z: nz }), z: nz }) || hitsCeiling(hole, { x: nx, y: ny + terrainHeight(hole, { x: nx, z: nz }), z: nz })) {
      treeHits++;
      break;
    }
    if (hitSponsorSign(hole, { x, z }, { x: nx, y: ny + terrainHeight(hole, { x: nx, z: nz }), z: nz })) {
      treeHits++;
      signHit = true;
      break;
    }
    if (Math.hypot(nx - basket.x, nz - basket.z) < basketFootprint(hole)) break;

    x = nx;
    z = nz;
    skipped += speed * dt;
    y = ny;
    if (y <= 0.04) {
      y = 0.04;
      if (wet({ x, z })) {
        outcome = "water";
      } else if (bounces < 3 && speed > 3) {
        bounces++;
        const ground = surfaceAt(hole, { x, z });
        speed *= ground === "sand" ? 0.38 : ground === "concrete" ? 0.88 : ground === "dirt" ? 0.55 : courseDressing(hole).wooded ? 0.58 : fairway({ x, z }) ? 0.72 : 0.5;
        vy = Math.max(1.4, Math.abs(vy) * 0.65);
        heading -= hand * (0.08 + flight.fade * 0.025);
      } else {
        vy = 0;
        speed *= 0.45;
      }
    }
    if (bounces >= 3 && y <= 0.04) speed *= Math.exp(-5 * dt);
    bank *= 0.94;
    frames.push({ x, y, z, bank, nose: 0, heading });
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) outcome = "ob";
    if (outcome !== "landed") break;
    if (bounces >= 3 && y <= 0.04 && speed < 0.5) break;
  }

  if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) outcome = "ob";
  if (outcome === "landed" && wet({ x, z })) outcome = "water";
  const last = frames[frames.length - 1];
  frames[frames.length - 1] = { ...last, y: 0.04, bank: 0, nose: 0 };

  const rest = { x, z };
  let next = rest;
  let message: string;
  if (outcome === "water" || outcome === "ob") {
    next = { ...start };
    message = outcome === "water"
      ? "Water hazard. One penalty stroke; throw again from your previous lie."
      : "Out of bounds. One penalty stroke; throw again from your previous lie.";
  } else {
    const bd = distance(rest, basket);
    if (bd < basketClearance(hole)) {
      const h = bd > 0.001 ? headingTo(basket, rest) : settings.aim * Math.PI / 180;
      next = { x: basket.x + Math.sin(h) * basketClearance(hole), z: basket.z + Math.cos(h) * basketClearance(hole) };
    }
    message = `${signHit ? "Hit a sponsor sign. " : treeHits ? `Hit ${treeHits === 1 ? "a tree" : `${treeHits} trees`}. ` : ""}Skipped ${Math.round(skipped / FT)} ft. ${Math.round(distance(next, basket) / FT)} ft to the basket.`;
  }
  return { ...sim, frames, outcome, rest, next, treeHits, carried: distance(start, rest), message };
}
