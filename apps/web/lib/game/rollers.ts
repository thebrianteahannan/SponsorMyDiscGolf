import { basketOf, clamp, pathDistance, type Hole } from "./holes";
import { basketFootprint } from "./raisedBasket";
import { hitSponsorSign, signHitId } from "./sponsorSigns";
import { hasTerrain, terrainHeight } from "./terrain";
import { treeShape, type Flight, type ThrowSettings } from "./physics";
import { groundDrag, inBush } from "./courseDressing";

const RAD = Math.PI / 180;

export type Roller = {
  x: number;
  y: number;
  z: number;
  speed: number;
  heading: number;
  bank: number;
  time: number;
  direction: number;
  initialBank: number;
  done: boolean;
};

export function intentionalRoller(settings: ThrowSettings) {
  if (settings.throwType) return settings.throwType === "roller";
  return settings.hyzer >= 35 && settings.velocity >= 15 &&
    (!settings.puttType || settings.puttType === "short");
}

export function startRoller(
  x: number, y: number, z: number, vx: number, vz: number,
  bank: number, settings: ThrowSettings, assisted: boolean,
): Roller | null {
  if (assisted) return null;
  const hand = settings.style === "backhand" ? 1 : -1;
  const anhyzer = bank * hand;
  const speed = Math.hypot(vx, vz);
  const steep = intentionalRoller(settings)
    ? anhyzer >= 25 * RAD
    : settings.hyzer > 0 && anhyzer >= 60 * RAD && (!settings.puttType || settings.puttType === "short");
  if (settings.throwType === "roller" ? speed < 1 : !steep || speed < 5) return null;
  return {
    x, y, z,
    speed: speed * (0.78 + 0.12 * clamp(settings.spin / 100, 0, 1)),
    heading: Math.atan2(vx, vz),
    bank,
    time: 0,
    direction: hand,
    initialBank: bank,
    done: false,
  };
}

export function stepRoller(
  r: Roller, hole: Hole, settings: ThrowSettings, flight: Flight, dt: number,
): { treeHit: number | null } {
  r.time += dt;
  const fairway = pathDistance(r, hole.path) <= hole.fairwayWidth / 2;
  const spin = clamp(settings.spin / 100, 0.1, 1);
  const surface = groundDrag(hole, r);
  const friction = (surface < 4.5 ? surface : fairway && surface === 4.5 ? 4.5 : Math.max(fairway ? 4.5 : 6.2, surface)) * (1.15 - 0.3 * spin) * (flight.speed <= 3 ? 1.2 : 1);
  let slope = 0;
  if (hasTerrain(hole)) {
    const ahead = { x: r.x + Math.sin(r.heading) * 0.5, z: r.z + Math.cos(r.heading) * 0.5 };
    slope = (terrainHeight(hole, ahead) - terrainHeight(hole, r)) / 0.5;
  }
  r.speed = Math.max(0, r.speed - (friction + slope * 9.81) * dt);

  // Anhyzer rollers curve left for backhand and right for forehand.
  // Overstable discs cut more sharply, and every roller turns more as it slows.
  const stability = 1 + flight.fade * 0.18 + flight.turn * 0.08;
  const turn = r.speed > 0
    ? clamp((0.004 + 0.04 / Math.max(r.speed, 2)) * stability, 0.002, 0.04)
    : 0;
  r.heading -= r.direction * turn * r.speed * dt;

  const nx = r.x + Math.sin(r.heading) * r.speed * dt;
  const nz = r.z + Math.cos(r.heading) * r.speed * dt;
  let treeHit: number | null = null;
  for (let j = 0; j < hole.trees.length; j++) {
    const tree = hole.trees[j];
    if (Math.hypot(nx - tree.x, nz - tree.z) < treeShape(tree.scale, tree.pine, tree).trunk + 0.08) {
      treeHit = j;
      break;
    }
  }
  if (treeHit === null && inBush(hole, { x: nx, z: nz })) treeHit = -2;
  if (treeHit === null) {
    const sign = hitSponsorSign(hole, r, { x: nx, y: r.y + terrainHeight(hole, { x: nx, z: nz }), z: nz });
    if (sign) treeHit = signHitId(sign.index);
  }
  const basket = basketOf(hole);
  const pole = Math.hypot(nx - basket.x, nz - basket.z) < basketFootprint(hole);
  if (treeHit !== null || pole) {
    r.speed = 0;
  } else {
    r.x = nx;
    r.z = nz;
  }

  // Stand the disc up on its edge, then let it fall flat as it loses speed.
  const upright = r.direction * 1.25;
  const rise = clamp(r.time / 0.15, 0, 1);
  let bank = r.initialBank + (upright - r.initialBank) * rise;
  const falling = clamp((3.5 - r.speed) / 3.5, 0, 1);
  bank *= 1 - falling * falling;
  r.bank = bank;
  r.y = 0.04 + (0.27 * Math.abs(Math.sin(bank)));
  if (r.speed <= 0.15) {
    r.speed = 0;
    r.bank = 0;
    r.y = 0.04;
    r.done = true;
  }
  return { treeHit };
}
