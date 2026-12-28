import type { Hole } from "./holes";
import type { ThrowSettings } from "./physics";
import { weatherFor } from "./weather";

export type Conditions = "mild" | "hot" | "wet";

const session = Math.floor(Math.random() * 1000);

export function holeConditions(hole: Hole): Conditions {
  const weather = weatherFor(hole.id);
  if (weather) {
    if (weather.kind === "rain" || weather.kind === "storm" || weather.kind === "snow") return "wet";
    return weather.temperature >= 29 ? "hot" : "mild";
  }
  let hash = session;
  for (const ch of hole.id) hash = (hash * 31 + ch.charCodeAt(0)) % 9973;
  return (["mild", "hot", "wet"] as const)[hash % 3];
}

export const CONDITIONS_LABEL: Record<Conditions, string> = {
  mild: "Helps with sweaty hands",
  hot: "It's hot out — sweaty hands slip",
  wet: "It's wet out — wet hands slip",
};

/** Multiplier on throw difficulty from the player's grip. */
export function gripFactor(hole: Hole, settings: ThrowSettings) {
  const conditions = holeConditions(hole);
  if (settings.sandbag) return conditions === "mild" ? 0.9 : 0.95;
  return conditions === "wet" ? 1.3 : conditions === "hot" ? 1.2 : 1;
}

/** Multiplier on the chance of making a putt or upshot. */
export function gripAccuracy(hole: Hole, settings: ThrowSettings) {
  const conditions = holeConditions(hole);
  if (settings.sandbag) return conditions === "mild" ? 1.03 : 1.02;
  return conditions === "wet" ? 0.88 : conditions === "hot" ? 0.92 : 1;
}
