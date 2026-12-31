import { clearMandoTrees, mandoGates } from "./mandos";
import {
  FT, basketOf, distance, headingTo, holeLength, inWater, pathDistance, pointAlong, populateHole, segmentDistance,
  type Hole, type LayoutPin, type LayoutTee, type PinColor, type Point, type Tree, type Water,
} from "./holes";

export const LIMONA_ID = "way-678302371";

/** 2017 course-map pixels. 300 ft spans 213 px, north is up. */
const FT_PER_PX = 300 / 213;
const M_PER_PX = FT_PER_PX * FT;

type Px = { x: number; y: number };
type Site = { tees: [number, number]; pins: Px[] };

const TEES: Record<number, Px> = {
  1: { x: 168.5, y: 305.5 }, 2: { x: 158.5, y: 70.5 }, 3: { x: 220.0, y: 306.5 },
  4: { x: 308.5, y: 250.5 }, 5: { x: 441.4, y: 70.0 }, 6: { x: 517.4, y: 190.0 },
  7: { x: 489.2, y: 348.8 }, 8: { x: 628.5, y: 153.2 }, 9: { x: 629.5, y: 434.5 },
  10: { x: 187.5, y: 309.5 }, 11: { x: 137.5, y: 87.5 }, 12: { x: 207.0, y: 277.5 },
  13: { x: 211.6, y: 298.5 }, 14: { x: 478.4, y: 69.0 }, 15: { x: 529.5, y: 132.0 },
  16: { x: 513.2, y: 295.8 }, 17: { x: 630.5, y: 86.5 }, 18: { x: 666.5, y: 423.5 },
};

/** Shared basket sites. Front nine and back nine replay the same corridors. */
const SITES: Site[] = [
  { tees: [1, 10], pins: [{ x: 217.5, y: 148.9 }, { x: 179.5, y: 131.9 }, { x: 204.5, y: 82.9 }] },
  { tees: [2, 11], pins: [{ x: 137.5, y: 280.9 }, { x: 109.5, y: 284.9 }] },
  { tees: [3, 12], pins: [{ x: 217.5, y: 148.9 }, { x: 200.5, y: 121.9 }, { x: 179.5, y: 131.9 }] },
  { tees: [4, 13], pins: [{ x: 386.5, y: 68.9 }, { x: 403.5, y: 62.9 }, { x: 417.5, y: 54.9 }] },
  { tees: [5, 14], pins: [{ x: 450.6, y: 240.9 }, { x: 433.5, y: 260.9 }, { x: 399.5, y: 288.9 }] },
  { tees: [6, 15], pins: [{ x: 389.5, y: 318.9 }, { x: 421.5, y: 338.9 }, { x: 365.5, y: 355.9 }] },
  { tees: [7, 16], pins: [{ x: 576.5, y: 126.9 }, { x: 544.5, y: 72.9 }, { x: 610.5, y: 83.9 }] },
  { tees: [8, 17], pins: [{ x: 578.2, y: 312.8 }, { x: 601.5, y: 348.9 }, { x: 545.5, y: 355.9 }] },
  { tees: [9, 18], pins: [{ x: 348.5, y: 410.9 }, { x: 351.4, y: 446.9 }, { x: 382.5, y: 396.9 }] },
];

/** Current red-layout distances in feet. */
const FEET = [222, 272, 231, 240, 252, 229, 336, 265, 365, 235, 246, 195, 380, 255, 345, 280, 360, 420];

const PONDS: Array<Px & { rx: number; ry: number }> = [
  { x: 352, y: 158, rx: 62, ry: 78 },
  { x: 575, y: 498, rx: 46, ry: 32 },
];

const CANOPY = new Set([2, 3, 5, 11, 12, 14]);
const PHOTO_WATER = new Set([1, 4, 5, 8, 10, 13, 18]);

const NOTES: Record<number, string> = {
  1: "Open grass into moss oaks. The basket looks out over the pond toward the hole 4 baskets.",
  2: "Uphill, then left to the basket. The street is straight ahead past the wood posts.",
  3: "Short hole through saw palmettos and moss oaks, from a sandy pad.",
  4: "Concrete tee beside the duckweed pond. The short basket is permanent, and the water rises and falls with rain.",
  5: "Concrete tee into the oak canopy. A large mossy oak stands about 60% down the fairway on the right.",
  6: "Moss oaks and a raised wood basket. A small gully crosses the fairway about 30 feet before the basket.",
  7: "Concrete pad, moss oaks, and an uphill fairway.",
  8: "Concrete pad, bollards, and the road. Open grass under oaks, with water beyond the basket.",
  9: "Ferns and wooden posts near the tee. The hole finishes toward the pavilion and parking lot.",
  10: "Concrete pad and open grass under oaks. This basket is shared with hole 1.",
  11: "Sandy path, with the road and houses beyond.",
  12: "Concrete pad, oaks, and a short shot to the basket shared with hole 3.",
  13: "Sandy fairway dropping toward the pond. Palms and oaks, and the basket is shared with hole 4.",
  14: "Sandy fairway. A double mando runs through two trees just off the tee.",
  15: "Straight fairway to the raised basket shared with hole 6. Hole 7's basket sits off the left, with the street behind.",
  16: "Grassy fairway through oaks. The basket is shared with hole 7.",
  17: "Sandy pad beside the road and bollards. The basket is shared with hole 8.",
  18: "Sandy tee with wooden posts and palms. The basket sits in front of the pond.",
};

const round = (n: number) => Math.round(n * 100) / 100;
const world = (p: Px): Point => ({ x: p.x * M_PER_PX, z: -p.y * M_PER_PX });
const oak = (x: number, z: number, scale: number): Tree => ({ x: round(x), z: round(z), scale, pine: false, kind: "oak" });

function siteOf(hole: number) {
  return SITES.find((site) => site.tees.includes(hole))!;
}

function localizer(origin: Point, pin: Point) {
  const angle = headingTo(origin, pin);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return (p: Point): Point => {
    const dx = p.x - origin.x;
    const dz = p.z - origin.z;
    return { x: round(dx * c - dz * s), z: round(dx * s + dz * c) };
  };
}

function nearestPin(hole: number, pins: Px[]) {
  const target = FEET[hole - 1];
  const tee = TEES[hole];
  let best = 0;
  let gap = Infinity;
  pins.forEach((pin, i) => {
    const feet = Math.hypot(pin.x - tee.x, pin.y - tee.y) * FT_PER_PX;
    const miss = Math.abs(feet - target);
    if (miss < gap) {
      gap = miss;
      best = i;
    }
  });
  return best;
}

function scaleHole(hole: Hole, factor: number): Hole {
  const scale = (p: Point): Point => ({ x: round(p.x * factor), z: round(p.z * factor) });
  return {
    ...hole,
    path: hole.path.map(scale),
    trees: hole.trees.map((tree) => ({ ...tree, x: round(tree.x * factor), z: round(tree.z * factor) })),
    water: hole.water.map((water) => ({
      ...water,
      x: round(water.x * factor),
      z: round(water.z * factor),
      rx: round(water.rx * factor),
      rz: round(water.rz * factor),
    })),
    tees: hole.tees?.map((tee) => ({ ...tee, ...scale(tee) })),
    pins: hole.pins?.map((pin) => ({ ...pin, ...scale(pin) })),
  };
}

function pond(x: number, z: number, rx: number, rz: number): Water {
  return { x: round(x), z: round(z), rx: round(rx), rz: round(rz), rotation: 0 };
}

function photoWater(number: number, hole: Hole): Water[] {
  const length = holeLength(hole);
  const basket = basketOf(hole);
  if (number === 1) return [pond(16, length * 0.58, 15, 18), pond(8, basket.z + 20, 16, 12)];
  if (number === 4) return [pond(-2, length * 0.5, 20, length * 0.34)];
  if (number === 5) return [pond(-20, length * 0.38, 14, 16), pond(-4, basket.z + 20, 14, 11)];
  if (number === 8) return [pond(2, basket.z + 20, 16, 12)];
  if (number === 10) return [pond(14, length * 0.62, 14, 16), pond(6, basket.z + 20, 15, 11)];
  if (number === 13) return [pond(-12, length * 0.58, 16, 18)];
  if (number === 18) return [pond(0, basket.z + 22, 18, 13)];
  return hole.water;
}

function keepMapWater(number: number) {
  return number !== 9;
}

function crossesFairway(hole: Hole, water: Water) {
  for (let step = 1; step <= 18; step++) {
    if (inWater(pointAlong(hole.path, step / 20), water, 1)) return true;
  }
  return false;
}

function dryTrees(hole: Hole) {
  return hole.trees.filter((tree) => !hole.water.some((water) => inWater(tree, water, 1.2)));
}

function placeOak(hole: Hole, tree: Tree, gap: number) {
  hole.trees = hole.trees.filter((item) => distance(item, tree) > gap);
  hole.trees.push(tree);
}

function shapeHole(number: number, hole: Hole): Hole {
  const length = holeLength(hole);
  const basket = basketOf(hole);
  const water = PHOTO_WATER.has(number)
    ? photoWater(number, hole)
    : keepMapWater(number)
      ? hole.water.filter((body) => !crossesFairway(hole, body) && !inWater(basket, body, 3) && !inWater(hole.path[0], body, 3))
      : [];
  const next: Hole = {
    ...hole,
    water: water.filter((body) => !inWater(hole.path[0], body, 2) && !inWater(basket, body, 2)),
    note: NOTES[number],
  };
  next.trees = dryTrees(next);

  if (number === 1 || number === 10) next.terrain = { elevation: -5 * FT, undulation: 1.6 * FT };
  if (number === 2) next.terrain = { elevation: 9 * FT, undulation: 1.8 * FT };
  if (number === 4) next.terrain = { elevation: -3 * FT, undulation: 1.2 * FT };
  if (number === 7) next.terrain = { elevation: 11 * FT, undulation: 1.6 * FT };
  if (number === 13) next.terrain = { elevation: -8 * FT, undulation: 1.8 * FT };
  if (number === 6 || number === 15) {
    const dip = pointAlong(next.path, 1 - (30 * FT) / length);
    next.terrain = { elevation: 0, undulation: 1.2 * FT, mounds: [{ x: round(dip.x), z: round(dip.z), height: -1.4, radius: 8 }] };
    next.raisedBasket = { style: "wood", height: 4 * FT };
  }
  if (number === 14) next.mandos = [{ kind: "double", at: 0.2, offset: 0, width: 24 * FT, side: 1 }];

  if (number === 5) {
    const spot = pointAlong(next.path, 0.6);
    const side = next.fairwayWidth / 2 + 3.2;
    placeOak(next, oak(spot.x + Math.cos(spot.heading) * side, spot.z - Math.sin(spot.heading) * side, 3.5), 5);
  }

  const cleared = clearMandoTrees(next);
  if (number !== 14) return cleared;
  const gate = mandoGates(cleared)[0];
  if (!gate) return cleared;
  const right = { x: Math.cos(gate.heading), z: -Math.sin(gate.heading) };
  gate.markers.forEach((marker, index) => {
    const outward = index === 0 ? -1.4 : 1.4;
    placeOak(cleared, oak(marker.x + right.x * outward, marker.z + right.z * outward, 2.8), 2.2);
  });
  return cleared;
}

function buildHole(number: number): Hole {
  const site = siteOf(number);
  const pair = site.tees[0] === number ? site.tees[1] : site.tees[0];
  const pinIndex = nearestPin(number, site.pins);
  const teeW = world(TEES[number]);
  const pinW = world(site.pins[pinIndex]);
  const toLocal = localizer(teeW, pinW);
  const pin = toLocal(pinW);
  const path: Point[] = number === 2
    ? [{ x: 0, z: 0 }, { x: round(pin.z * 0.2), z: round(pin.z * 0.56) }, pin]
    : [{ x: 0, z: 0 }, pin];

  const water: Water[] = [];
  const heading = headingTo(teeW, pinW);
  if (!PHOTO_WATER.has(number)) {
    for (const pondSpot of PONDS) {
      const center = toLocal(world(pondSpot));
      const body: Water = {
        x: center.x,
        z: center.z,
        rx: round(pondSpot.rx * M_PER_PX),
        rz: round(pondSpot.ry * M_PER_PX),
        rotation: round(-heading),
      };
      const gap = Math.min(...path.slice(1).map((point, i) => segmentDistance(body, path[i], point)));
      if (gap < Math.max(body.rx, body.rz) + 28 && water.length < 4) water.push(body);
    }
  }

  const colors: PinColor[] = ["red", "yellow", "white"];
  const pins: LayoutPin[] = site.pins.map((spot, i) => ({
    ...toLocal(world(spot)),
    color: colors[i],
    style: i === 1 ? "tour" : "classic",
  }));
  const primary = pins[pinIndex];
  const ordered = [primary, ...pins.filter((spot) => spot.color !== primary.color)];
  const tees: LayoutTee[] = [
    { x: 0, z: 0, color: "red" },
    { ...toLocal(world(TEES[pair])), color: "yellow" },
  ];

  const canopy = CANOPY.has(number);
  let hole = populateHole(
    {
      id: `${LIMONA_ID}-${number}`,
      name: `Limona DGC — Hole ${number}`,
      par: 3,
      path,
      fairwayWidth: canopy ? 22 : 28,
      note: NOTES[number],
    },
    "scattered",
    false,
    1482 + number * 17,
    [],
    water,
  );
  hole = {
    ...hole,
    forest: "oak",
    canopy: canopy ? { height: 6.2 } : undefined,
    tees,
    pins: ordered.map((spot, i) => ({ ...spot, color: colors[i] })),
    band: "red",
    style: "classic",
    trees: hole.trees
      .filter((tree) => pathDistance(tree, [tees[1], ordered[0]]) > 8)
      .map((tree) => ({ ...tree, kind: "oak" as const, pine: false })),
  };

  const mapped = holeLength(hole) / FT;
  const target = FEET[number - 1];
  if (mapped > 20) hole = scaleHole(hole, target / mapped);
  return shapeHole(number, hole);
}

export function limonaCourse(): { name: string; holes: Hole[] } {
  return { name: "Limona DGC", holes: Array.from({ length: 18 }, (_, i) => buildHole(i + 1)) };
}
