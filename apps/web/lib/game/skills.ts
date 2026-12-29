import type { PlayerProfile } from "../types";
import { applyBalance, parseBalance, type StatBalance } from "./statBalance";

export type PlayerSkill = {
  id: string;
  name: string;
  rating: number;
  pdgaNumber?: string;
  maxDrive: number;
  c1: number;
  c2: number;
  accuracy: number;
  consistency: number;
};

export const SKILL_LEVELS: Array<PlayerSkill & { price: number; holes: number }> = [
  { id: "base", name: "Beginner", rating: 800, maxDrive: 250, c1: 60, c2: 5, accuracy: 55, consistency: 60, price: 0, holes: 0 },
  { id: "recreational", name: "Recreational", rating: 850, maxDrive: 310, c1: 70, c2: 8, accuracy: 65, consistency: 69, price: 40, holes: 3 },
  { id: "intermediate", name: "Intermediate", rating: 900, maxDrive: 380, c1: 78, c2: 12, accuracy: 74, consistency: 77, price: 100, holes: 8 },
  { id: "advanced", name: "Advanced", rating: 950, maxDrive: 450, c1: 85, c2: 18, accuracy: 83, consistency: 84, price: 200, holes: 15 },
  { id: "pro", name: "Pro", rating: 1000, maxDrive: 525, c1: 91, c2: 25, accuracy: 91, consistency: 91, price: 350, holes: 30 },
  { id: "elite", name: "Elite pro", rating: 1050, maxDrive: 600, c1: 96, c2: 32, accuracy: 97, consistency: 96, price: 500, holes: 50 },
];

// Distances for a 950-rated player; other skill levels scale with their maximum drive.
const DISTANCES_950: Record<string, number> = {
  putter: 285,
  "putter-glide": 305,
  approach: 315,
  "approach-straight": 335,
  midrange: 350,
  "midrange-glide": 375,
  fairway: 390,
  "fairway-fast": 410,
  driver: 435,
  "driver-fast": 450,
};

export function discMaxDistance(skill: PlayerSkill, discId: string): number {
  return Math.round(skill.maxDrive * (DISTANCES_950[discId] ?? 450) / 450);
}

export const BASE_SKILL: PlayerSkill = SKILL_LEVELS[0];

export function skillForRating(rating: number): PlayerSkill {
  let low = SKILL_LEVELS[0];
  let high = SKILL_LEVELS[0];
  for (const candidate of SKILL_LEVELS) {
    if (rating >= candidate.rating) low = candidate;
    high = candidate;
    if (rating <= candidate.rating) break;
  }
  const span = high.rating - low.rating;
  const t = span > 0 ? Math.min(1, Math.max(0, (rating - low.rating) / span)) : 0;
  const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
  return {
    id: low.id,
    name: low.name,
    rating,
    maxDrive: mix(low.maxDrive, high.maxDrive),
    c1: mix(low.c1, high.c1),
    c2: mix(low.c2, high.c2),
    accuracy: mix(low.accuracy, high.accuracy),
    consistency: mix(low.consistency, high.consistency),
  };
}

export function pdgaSkill(profile: PlayerProfile): PlayerSkill | null {
  if (!profile.pdgaNumber?.replace(/\D/g, "")) return null;
  const history = (profile.ratingHistory ?? [])
    .filter((entry) => Number.isFinite(entry.rating) && entry.rating > 0)
    .slice()
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const rating = [profile.rating, history[0]?.rating, profile.highestRating]
    .find((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
  if (!rating) return null;
  const skill = skillForRating(rating);
  const tournaments = Math.max(profile.tournamentsPlayedThisYear || 0, profile.pastTournaments?.length || 0);
  const recent = history.slice(0, 4).map((entry) => entry.rating);
  const stable = recent.length >= 2 && Math.max(...recent) - Math.min(...recent) <= 15;
  const points = (profile.seasonPoints?.proTotal || 0) + (profile.seasonPoints?.amateurTotal || 0);
  const experience = tournaments >= 15 ? 2 : tournaments >= 5 ? 1 : 0;
  return {
    ...skill,
    id: "own",
    name: profile.name || "My avatar",
    pdgaNumber: profile.pdgaNumber,
    accuracy: Math.min(99, skill.accuracy + (points > 0 ? 1 : 0)),
    consistency: Math.min(99, skill.consistency + experience + (stable ? 1 : 0)),
  };
}

export type GameProgress = {
  coins: number;
  completed: number;
  unlocked: string[];
  selected: string;
  recent: string[];
  balance?: Record<string, StatBalance>;
};

export type ProgressAction =
  | { action: "complete"; id: string; strokes: number; par: number }
  | { action: "buy" | "select"; player: string }
  | { action: "balance"; player: string; balance: StatBalance }
  | { action: "found" };

export function emptyProgress(): GameProgress {
  return { coins: 0, completed: 0, unlocked: [], selected: "own", recent: [] };
}

export function parseProgress(value: unknown): GameProgress {
  if (!value || typeof value !== "object") return emptyProgress();
  const v = value as Partial<GameProgress>;
  const count = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  return {
    coins: count(v.coins),
    completed: count(v.completed),
    unlocked: Array.isArray(v.unlocked) ? v.unlocked.filter((id) => SKILL_LEVELS.some((s) => s.id === id)) : [],
    selected: typeof v.selected === "string" ? v.selected : "own",
    recent: Array.isArray(v.recent) ? v.recent.filter((id): id is string => typeof id === "string").slice(-30) : [],
    ...(v.balance && typeof v.balance === "object" ? { balance: Object.fromEntries(["own", ...SKILL_LEVELS.map((s) => s.id)].flatMap((id) => {
      const b = parseBalance(v.balance![id]);
      return b && Object.keys(b).length ? [[id, b]] : [];
    })) } : {}),
  };
}

export function ownsPlayer(progress: GameProgress, id: string) {
  const level = SKILL_LEVELS.find((s) => s.id === id);
  return Boolean(level && (id === "base" || progress.unlocked.includes(id) || progress.completed >= level.holes));
}

export function baseSkill(progress: GameProgress, own: PlayerSkill | null): PlayerSkill {
  if (progress.selected === "own") return own ?? BASE_SKILL;
  const level = SKILL_LEVELS.find((s) => s.id === progress.selected);
  return level && ownsPlayer(progress, level.id) ? level : own ?? BASE_SKILL;
}

export function activeSkill(progress: GameProgress, own: PlayerSkill | null): PlayerSkill {
  const base = baseSkill(progress, own);
  return applyBalance(base, progress.balance?.[base.id]);
}

export function holeReward(strokes: number, par: number) {
  return 20 + (strokes <= par ? 10 : 0) + (strokes < par ? 10 : 0) + (strokes === 1 ? 20 : 0);
}

export function applyProgress(progress: GameProgress, action: ProgressAction): GameProgress {
  const next = { ...progress, unlocked: [...progress.unlocked], recent: [...progress.recent] };
  if (!action || typeof action !== "object") throw new Error("Invalid game action.");
  if (action.action === "complete") {
    if (typeof action.id !== "string" || !action.id || action.id.length > 100 ||
      !Number.isInteger(action.strokes) || action.strokes < 1 || action.strokes > 1000 ||
      !Number.isInteger(action.par) || action.par < 2 || action.par > 6) {
      throw new Error("Invalid hole result.");
    }
    if (next.recent.includes(action.id)) return next;
    next.completed++;
    next.coins += holeReward(action.strokes, action.par);
    next.recent = [...next.recent, action.id].slice(-30);
    for (const level of SKILL_LEVELS) {
      if (level.id !== "base" && next.completed >= level.holes && !next.unlocked.includes(level.id)) {
        next.unlocked.push(level.id);
      }
    }
    return next;
  }
  if (action.action === "balance") {
    if (action.player !== "own" && !ownsPlayer(next, action.player)) throw new Error("Earn or buy this player first.");
    const balance = parseBalance(action.balance);
    if (!balance) throw new Error("Lower another stat before raising this one.");
    next.balance = { ...next.balance };
    if (Object.keys(balance).length) next.balance[action.player] = balance;
    else delete next.balance[action.player];
    return next;
  }
  if (action.action === "found") {
    next.coins += 15;
    return next;
  }
  if (action.action === "buy" || action.action === "select") {
    if (action.action === "select" && action.player === "own") {
      next.selected = "own";
      return next;
    }
    const level = SKILL_LEVELS.find((s) => s.id === action.player);
    if (!level) throw new Error("Unknown player.");
    if (action.action === "buy" && !ownsPlayer(next, level.id)) {
      if (next.coins < level.price) throw new Error("You don't have enough coins for this player.");
      next.coins -= level.price;
      next.unlocked.push(level.id);
    }
    if (!ownsPlayer(next, level.id)) throw new Error("Earn or buy this player first.");
    next.selected = level.id;
    return next;
  }
  throw new Error("Invalid game action.");
}
