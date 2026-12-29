import {
  FT, headingTo, holeLength, pathDistance, populateHole, segmentDistance,
  type Hole, type LayoutPin, type LayoutTee, type PinColor, type Point, type Water,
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

/** DGCR tee-sign distances in feet, used to scale the mapped lines. */
const FEET = [298, 272, 190, 275, 291, 273, 334, 289, 393, 316, 259, 225, 403, 287, 369, 272, 390, 443];

const PONDS: Array<Px & { rx: number; ry: number }> = [
  { x: 352, y: 158, rx: 62, ry: 78 },
  { x: 575, y: 498, rx: 46, ry: 32 },
];

const round = (n: number) => Math.round(n * 100) / 100;
const world = (p: Px): Point => ({ x: p.x * M_PER_PX, z: -p.y * M_PER_PX });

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

function buildHole(number: number): Hole {
  const site = siteOf(number);
  const pair = site.tees[0] === number ? site.tees[1] : site.tees[0];
  const pinIndex = nearestPin(number, site.pins);
  const teeW = world(TEES[number]);
  const pinW = world(site.pins[pinIndex]);
  const toLocal = localizer(teeW, pinW);
  const pin = toLocal(pinW);
  const bend = number === 5 || number === 14 ? 8 : 0;
  const path: Point[] = bend
    ? [{ x: 0, z: 0 }, { x: bend, z: round(pin.z * 0.55) }, pin]
    : [{ x: 0, z: 0 }, pin];

  const water: Water[] = [];
  const heading = headingTo(teeW, pinW);
  for (const pond of PONDS) {
    const center = toLocal(world(pond));
    const body: Water = {
      x: center.x,
      z: center.z,
      rx: round(pond.rx * M_PER_PX),
      rz: round(pond.ry * M_PER_PX),
      rotation: round(-heading),
    };
    const gap = Math.min(...path.slice(1).map((point, i) => segmentDistance(body, path[i], point)));
    if (gap < Math.max(body.rx, body.rz) + 28 && water.length < 4) water.push(body);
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

  const wooded = number !== 9 && number !== 18;
  let hole = populateHole(
    {
      id: `${LIMONA_ID}-${number}`,
      name: `Limona DGC — Hole ${number}`,
      par: 3,
      path,
      fairwayWidth: wooded ? 20 : 26,
      note: "Red is this hole's tee and pin. Gold and white are the other basket spots, and yellow is the paired hole's tee on the same corridor.",
    },
    wooded ? "wooded" : "scattered",
    false,
    1482 + number * 17,
    [],
    water,
  );
  hole = {
    ...hole,
    forest: "oak",
    canopy: wooded ? { height: 5.5 } : undefined,
    tees,
    pins: ordered.map((spot, i) => ({ ...spot, color: colors[i] })),
    band: "red",
    style: "classic",
    trees: hole.trees
      .filter((tree) => pathDistance(tree, [tees[1], ordered[0]]) > 8)
      .map((tree) => ({ ...tree, kind: "oak" as const, pine: false })),
  };

  if (number === 1 || number === 10) hole.terrain = { elevation: -7 * FT, undulation: 2.2 * FT };
  if (number === 13) hole.terrain = { elevation: -10 * FT, undulation: 2.4 * FT };
  if (number === 9 || number === 18) hole.terrain = { elevation: 9 * FT, undulation: 2.6 * FT };
  if (number === 6 || number === 15) hole.raisedBasket = { style: "wood", height: 4 * FT };
  if (number === 14) hole.mandos = [{ kind: "double", at: 0.42, offset: 0, width: 28 * FT, side: 1 }];
  if (number === 8 || number === 17) hole.mandos = [{ kind: "single", at: 0.48, offset: 6, width: 24 * FT, side: -1 }];

  const mapped = holeLength(hole) / FT;
  const target = FEET[number - 1];
  if (mapped > 20) hole = scaleHole(hole, target / mapped);
  return hole;
}

export function limonaCourse(): { name: string; holes: Hole[] } {
  return { name: "Limona DGC", holes: Array.from({ length: 18 }, (_, i) => buildHole(i + 1)) };
}
