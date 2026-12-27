import { useSyncExternalStore } from "react";

export type DistanceUnit = "ft" | "m";
const KEY = "smdg-game-distance-unit";
const listeners = new Set<() => void>();
let current: DistanceUnit | null = null;

export function getDistanceUnit(): DistanceUnit {
  if (current) return current;
  if (typeof window === "undefined") return "ft";
  try {
    current = window.localStorage.getItem(KEY) === "m" ? "m" : "ft";
  } catch {
    current = "ft";
  }
  return current;
}

export function setDistanceUnit(unit: DistanceUnit) {
  current = unit;
  try {
    window.localStorage.setItem(KEY, unit);
  } catch {
    // The selected unit still applies for this session.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeDistanceUnit(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDistanceUnit() {
  return useSyncExternalStore(subscribeDistanceUnit, getDistanceUnit, () => "ft" as DistanceUnit);
}

export function formatFeet(value: number, unit: DistanceUnit = getDistanceUnit()) {
  return unit === "m" ? `${Math.round(value * 0.3048)} m` : `${value} ft`;
}

export function formatDistance(meters: number, unit: DistanceUnit = getDistanceUnit()) {
  return unit === "m" ? `${Math.round(meters)} m` : `${Math.round(meters / 0.3048)} ft`;
}

export function convertDistanceText(text: string, unit: DistanceUnit = getDistanceUnit()) {
  if (unit === "ft") return text;
  return text.replace(/(\d+(?:\.\d+)?) ft\b/g, (_, value: string) => formatFeet(Number(value), unit));
}
