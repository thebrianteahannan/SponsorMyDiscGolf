export const WILDLIFE_EVENT = "smdg:wildlife";
const KEY = "smdg-wildlife";

export const WILDLIFE_LEVELS = ["Few", "Some", "Many"] as const;
export type WildlifeLevel = 0 | 1 | 2;

/** Default is Some, a little sparser than showing every animal. */
export function wildlifeLevel(): WildlifeLevel {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw === "0" || raw === "2") return Number(raw) as WildlifeLevel;
  } catch {
    // Keep the default when storage is unavailable.
  }
  return 1;
}

export function setWildlifeLevel(level: number) {
  const next = Math.max(0, Math.min(2, Math.round(level))) as WildlifeLevel;
  try { window.localStorage.setItem(KEY, String(next)); } catch { /* Ignore unavailable storage. */ }
  window.dispatchEvent(new Event(WILDLIFE_EVENT));
}

export function wildlifeCount(total: number, level = typeof window === "undefined" ? 1 : wildlifeLevel()) {
  if (total <= 1) return total;
  const share = level <= 0 ? 0.34 : level === 1 ? 0.66 : 1;
  return Math.max(1, Math.min(total, Math.round(total * share)));
}
