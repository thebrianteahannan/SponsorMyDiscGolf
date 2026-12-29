import {
  basketOf, distance, hashString, headingTo, teeOf,
  type BasketStyle, type Hole, type LayoutPin, type LayoutTee, type PinColor, type Point,
} from "./holes";

export const PIN_COLORS: PinColor[] = ["blue", "yellow", "red", "white", "orange"];
export const BASKET_STYLES: BasketStyle[] = ["classic", "park", "tour"];

export const COLOR_LOOK: Record<PinColor, {
  band: [string, string, string];
  stripe: string;
  text: string;
  inner: number;
  emissive: number;
  map: string;
  pad: number;
}> = {
  yellow: { band: ["#ffd84a", "#f6c21f", "#d9a40f"], stripe: "#1d2329", text: "#1d2329", inner: 0xd9a40f, emissive: 0x2a1e00, map: "#f0c93a", pad: 0xe0c24a },
  blue: { band: ["#8ec0ff", "#2f6fdb", "#1a4aa0"], stripe: "#0b1c3a", text: "#f4f8ff", inner: 0x1a4aa0, emissive: 0x061428, map: "#2f6fdb", pad: 0x3d74d4 },
  red: { band: ["#ff9a90", "#d63b32", "#9a221c"], stripe: "#3a0c0a", text: "#fff7f5", inner: 0x9a221c, emissive: 0x2a0806, map: "#d63b32", pad: 0xc4453c },
  white: { band: ["#f8f6f1", "#e6e1d6", "#cfc8ba"], stripe: "#2a2a28", text: "#1d2329", inner: 0xcfc8ba, emissive: 0x222018, map: "#e6e1d6", pad: 0xe8e4da },
  orange: { band: ["#ffc48a", "#ef7a22", "#c45a10"], stripe: "#3a1c08", text: "#1d2329", inner: 0xc45a10, emissive: 0x2a1204, map: "#ef7a22", pad: 0xe07a28 },
};

export const STYLE_LABEL: Record<BasketStyle, string> = {
  classic: "Classic",
  park: "Park",
  tour: "Tour",
};

export function colorFromTags(tags?: Record<string, string>): PinColor | undefined {
  const raw = `${tags?.colour ?? ""} ${tags?.color ?? ""} ${tags?.["disc_golf:colour"] ?? ""}`.toLowerCase();
  return PIN_COLORS.find((color) => raw.includes(color));
}

const round = (n: number) => Math.round(n * 100) / 100;

function offset(origin: Point, heading: number, forward: number, side: number): Point {
  return {
    x: round(origin.x + Math.sin(heading) * forward + Math.cos(heading) * side),
    z: round(origin.z + Math.cos(heading) * forward - Math.sin(heading) * side),
  };
}

function mappedHole(hole: Hole) {
  return Boolean(hole.note?.includes("OpenStreetMap"));
}

function styleFor(hole: Hole, salt = 0): BasketStyle {
  return hole.style ?? BASKET_STYLES[(hashString(hole.id + ":layout") + salt) % BASKET_STYLES.length];
}

/** Fill in basket colors, styles, and extra tees or pins when a hole does not already have them. */
export function withLayouts(hole: Hole): Hole {
  if (hole.pins?.length && hole.tees?.length) {
    return { ...hole, style: hole.style ?? styleFor(hole), band: hole.band ?? hole.pins[0].color };
  }
  const style = styleFor(hole);
  const hash = hashString(hole.id + ":layout");
  const primary = hole.band ?? PIN_COLORS[(hash >>> 3) % PIN_COLORS.length];
  const tee = teeOf(hole);
  const pin = basketOf(hole);
  const heading = hole.path.length > 1 ? headingTo(hole.path[hole.path.length - 2], pin) : 0;
  const multi = !mappedHole(hole) && !hole.raisedBasket
    && (hole.id === "starter-1" || hole.id === "starter-2" || hash % 4 === 0);
  const colors: PinColor[] = multi ? ["blue", "yellow", "red"] : [primary];
  const tees: LayoutTee[] = colors.map((color, i) => ({
    color,
    ...(color === (multi ? "yellow" : primary) ? tee : offset(tee, heading, -0.4 * i, (i % 2 === 0 ? -1 : 1) * (2.4 + i * 0.3))),
  }));
  const pins: LayoutPin[] = colors.map((color, i) => ({
    color,
    style: BASKET_STYLES[(hash + i) % BASKET_STYLES.length],
    ...(color === (multi ? "yellow" : primary) ? pin : offset(pin, heading, 0.8 + i * 0.6, (i % 2 === 0 ? -1 : 1) * (3.4 + i * 0.5))),
  }));
  return { ...hole, tees, pins, style, band: multi ? "yellow" : primary };
}

export function layoutColors(hole: Hole): PinColor[] {
  const laid = withLayouts(hole);
  const colors = PIN_COLORS.filter((color) => laid.pins?.some((pin) => pin.color === color));
  return colors.length ? colors : [laid.band ?? "yellow"];
}

export function defaultColor(hole: Hole): PinColor {
  const colors = layoutColors(hole);
  if (hole.band && colors.includes(hole.band)) return hole.band;
  return colors.includes("yellow") ? "yellow" : colors[0];
}

/** Move the path ends onto the chosen color so the rest of the game plays that layout. */
export function applyLayout(hole: Hole, color?: PinColor): Hole {
  const laid = withLayouts(hole);
  const colors = layoutColors(laid);
  const chosen = color && colors.includes(color) ? color : defaultColor(laid);
  const tee = laid.tees?.find((spot) => spot.color === chosen) ?? teeOf(laid);
  const pin = laid.pins?.find((spot) => spot.color === chosen);
  const end = pin ?? basketOf(laid);
  const path = laid.path.map((point, i) => {
    if (i === 0) return { x: tee.x, z: tee.z };
    if (i === laid.path.length - 1) return { x: end.x, z: end.z };
    return point;
  });
  return { ...laid, path, band: chosen, style: pin?.style ?? laid.style };
}

export function pinLook(hole: Hole): { color: PinColor; style: BasketStyle } {
  const color = hole.band ?? defaultColor(hole);
  const pin = hole.pins?.find((spot) => spot.color === color);
  return { color, style: pin?.style ?? hole.style ?? "classic" };
}

type MappedSpot = Point & { color?: PinColor };

/** Attach same-hole mapped tees and baskets, keeping the path ends as one layout. */
export function attachMappedLayouts(hole: Hole, tees: MappedSpot[], pins: MappedSpot[]): Hole {
  const near = (spot: Point, origin: Point) => distance(spot, origin) < 70;
  const unique = (spots: MappedSpot[], origin: Point) => {
    const kept: MappedSpot[] = [];
    for (const spot of spots) {
      if (!near(spot, origin)) continue;
      if (kept.some((other) => distance(other, spot) < 1.2)) continue;
      kept.push(spot);
    }
    return kept.slice(0, 5);
  };
  const teeSpots = unique([{ ...teeOf(hole) }, ...tees], teeOf(hole));
  const pinSpots = unique([{ ...basketOf(hole) }, ...pins], basketOf(hole));
  if (teeSpots.length < 2 && pinSpots.length < 2) {
    return withLayouts({ ...hole, style: styleFor(hole) });
  }
  const used = new Set<PinColor>();
  const paint = (spots: MappedSpot[], origin: Point): Array<Point & { color: PinColor }> => spots.map((spot, i) => {
    let color = spot.color;
    if (!color || (used.has(color) && distance(spot, origin) > 0.4)) {
      color = PIN_COLORS.find((candidate) => !used.has(candidate)) ?? PIN_COLORS[i % PIN_COLORS.length];
    }
    used.add(color);
    return { x: spot.x, z: spot.z, color };
  });
  const hash = hashString(hole.id + ":layout");
  used.clear();
  const laidPins: LayoutPin[] = paint(pinSpots, basketOf(hole)).map((spot, i) => ({
    ...spot,
    style: BASKET_STYLES[(hash + i) % BASKET_STYLES.length],
  }));
  used.clear();
  const laidTees: LayoutTee[] = paint(teeSpots, teeOf(hole));
  // Pair colors so each pin color also has a tee when possible.
  for (const pin of laidPins) {
    if (!laidTees.some((tee) => tee.color === pin.color) && laidTees[0]) {
      laidTees.push({ ...teeOf(hole), color: pin.color });
    }
  }
  return { ...hole, tees: laidTees, pins: laidPins, style: styleFor(hole), band: laidPins[0].color };
}
