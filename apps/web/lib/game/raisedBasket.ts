import { BASKET_SCALE, FT, type Hole } from "./holes";

export type RaisedBasketStyle = "tree" | "lighthouse" | "wood";
export type RaisedBasket = { style: RaisedBasketStyle; height: number };

export const RAISED_BASKET_STYLES: { id: RaisedBasketStyle; label: string }[] = [
  { id: "tree", label: "Hanging from a tree" },
  { id: "lighthouse", label: "Lighthouse pedestal" },
  { id: "wood", label: "Wooden structure" },
];

export const RAISED_BASKET_RANGE = { min: 2, max: 12, default: 6 };

/** How far the basket is lifted above the ground. */
export const basketLift = (hole: Hole | undefined | null) => hole?.raisedBasket?.height ?? 0;

/** Height of the shortened pole's bottom on a raised basket, in basket units. */
export const RAISED_POLE_BOTTOM = 0.3;

/** Top of the pedestal beneath a raised basket. */
export const pedestalTop = (hole: Hole) => basketLift(hole) + RAISED_POLE_BOTTOM * BASKET_SCALE;

/** Radius of the structure holding up a raised basket, or 0 when it hangs. */
export const pedestalRadius = (hole: Hole) =>
  hole.raisedBasket?.style === "lighthouse" ? 0.62 : hole.raisedBasket?.style === "wood" ? 0.7 : 0;

/** Distance to keep the next lie from the basket. */
export const basketClearance = (hole: Hole) => Math.max(0.8, pedestalRadius(hole) + 0.45);

/** Whether a disc at this offset from the basket and height above its base strikes the pole or pedestal. */
export function hitsBasketSupport(hole: Hole, offset: number, above: number) {
  if (!hole.raisedBasket) return offset < 0.12 * BASKET_SCALE && above < 0.5 * BASKET_SCALE;
  const radius = pedestalRadius(hole);
  if (radius && above < RAISED_POLE_BOTTOM * BASKET_SCALE) return offset < radius + 0.1;
  return above >= RAISED_POLE_BOTTOM * BASKET_SCALE && above < 0.5 * BASKET_SCALE && offset < 0.12 * BASKET_SCALE;
}

/** Radius blocked at ground level beneath the basket. */
export const basketFootprint = (hole: Hole) =>
  hole.raisedBasket ? (pedestalRadius(hole) ? pedestalRadius(hole) + 0.1 : 0) : 0.12 * BASKET_SCALE;

export function parseRaisedBasket(v: unknown): RaisedBasket | undefined {
  if (!v || typeof v !== "object") return undefined;
  const { style, height } = v as Record<string, unknown>;
  if (!RAISED_BASKET_STYLES.some((s) => s.id === style)) return undefined;
  if (typeof height !== "number" || !Number.isFinite(height)) return undefined;
  if (height < RAISED_BASKET_RANGE.min * FT - 0.01 || height > RAISED_BASKET_RANGE.max * FT + 0.01) return undefined;
  return { style: style as RaisedBasketStyle, height };
}
