import type { PlayerSkill } from "./skills";

export const STATS = {
  maxDrive: { label: "Max drive", step: 15, min: 150, max: 700 },
  c1: { label: "C1 putts", step: 2, min: 20, max: 99 },
  c2: { label: "C2 putts", step: 2, min: 1, max: 60 },
  accuracy: { label: "Accuracy", step: 2, min: 20, max: 99 },
  consistency: { label: "Consistency", step: 2, min: 20, max: 99 },
} as const;

export type StatKey = keyof typeof STATS;
export type StatBalance = Partial<Record<StatKey, number>>;
export const STAT_KEYS = Object.keys(STATS) as StatKey[];
export const STAT_RANGE = 5;

export const pointsUsed = (balance: StatBalance) => STAT_KEYS.reduce((sum, k) => sum + (balance[k] ?? 0), 0);

/** Returns a cleaned balance, or null when it would exceed the player's rating. */
export function parseBalance(value: unknown): StatBalance | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: StatBalance = {};
  for (const k of STAT_KEYS) {
    const n = (value as Record<string, unknown>)[k] ?? 0;
    if (typeof n !== "number" || !Number.isInteger(n) || Math.abs(n) > STAT_RANGE) return null;
    if (n) out[k] = n;
  }
  return pointsUsed(out) <= 0 ? out : null;
}

export function statLimits(base: PlayerSkill, k: StatKey) {
  const { step, min, max } = STATS[k];
  return {
    low: -Math.min(STAT_RANGE, Math.max(0, Math.floor((base[k] - min) / step))),
    high: Math.min(STAT_RANGE, Math.max(0, Math.floor((max - base[k]) / step))),
  };
}

/** Fits a stored balance to the baseline, keeping the total at or below the rating. */
export function fitBalance(base: PlayerSkill, balance: StatBalance = {}): StatBalance {
  const out: StatBalance = {};
  for (const k of STAT_KEYS) {
    const { low, high } = statLimits(base, k);
    out[k] = Math.min(high, Math.max(low, balance[k] ?? 0));
  }
  while (pointsUsed(out) > 0) {
    const top = STAT_KEYS.reduce((a, b) => out[b]! > out[a]! ? b : a);
    out[top]!--;
  }
  return out;
}

export function applyBalance(base: PlayerSkill, balance?: StatBalance): PlayerSkill {
  if (!balance || !STAT_KEYS.some((k) => balance[k])) return base;
  const fit = fitBalance(base, balance);
  const next = { ...base };
  for (const k of STAT_KEYS) next[k] = base[k] + fit[k]! * STATS[k].step;
  return next;
}

/** Moves one stat a step. Raising a stat with no free points takes one from another stat. */
export function shiftStat(base: PlayerSkill, balance: StatBalance, k: StatKey, dir: 1 | -1): StatBalance | null {
  const next = fitBalance(base, balance);
  const { low, high } = statLimits(base, k);
  const target = next[k]! + dir;
  if (target < low || target > high) return null;
  next[k] = target;
  if (pointsUsed(next) > 0) {
    const at = STAT_KEYS.indexOf(k);
    const donors = [...STAT_KEYS.slice(at + 1), ...STAT_KEYS.slice(0, at)].filter((o) => next[o]! > statLimits(base, o).low);
    if (!donors.length) return null;
    const donor = donors.reduce((a, b) => next[b]! > next[a]! ? b : a);
    next[donor]!--;
  }
  return next;
}
