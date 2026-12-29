import { parseAceReplay } from "./aces";
import { parseAvatar, withShirtPrint, type Avatar } from "./avatar";
import type { GameCourse, Point } from "./holes";
import type { Frame, Outcome, Simulation, ThrowSettings } from "./physics";
import { ROUND_LENGTHS, TEST_COURSE, type RoundLength } from "./rounds";

export const CARD_SIZE = 4;
export const CARD_COLORS = ["#3dff6e", "#4cc9f0", "#ffb703", "#f72585"];
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const known = new Map<string, GameCourse>([[TEST_COURSE.id, TEST_COURSE]]);
const courseId = (v: unknown) => typeof v === "string" && /^[a-zA-Z0-9-]{8,64}$/.test(v) ? v : null;

export function rememberCourse(course: GameCourse) {
  if (courseId(course.id) && course.holes.length) known.set(course.id, course);
}
export const cardCourse = (id: unknown) => {
  const key = courseId(id);
  return key ? known.get(key) ?? null : null;
};
export const canHostCard = (course: GameCourse) => Boolean(courseId(course.id) && course.holes.length);

export function newCardCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}
export const cleanCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
export const validCode = (code: string) => code.length === 5 && [...code].every((c) => ALPHABET.includes(c));

export type CardMember = {
  id: string;
  name: string;
  avatar: Avatar | null;
  course: string;
  length: RoundLength;
  joined: number;
  ready?: number;
  timed?: boolean;
};

export type CardState = {
  id: string;
  match: number;
  index: number;
  scores: number[];
  strokes: number;
  finished: boolean;
  lie: Point;
  settings: ThrowSettings;
};

export type CardThrow = { id: string; match: number; index: number; lie: Point; settings: ThrowSettings; sim: Simulation };

const obj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
const int = (v: unknown, lo: number, hi: number): v is number => num(v, lo, hi) && Number.isInteger(v);
const text = (v: unknown, max: number) => typeof v === "string" ? v.trim().slice(0, max) : "";
const idOf = (v: unknown) => typeof v === "string" && /^[a-zA-Z0-9-]{8,64}$/.test(v) ? v : null;

function point(v: unknown): Point | null {
  return obj(v) && num(v.x, -2000, 2000) && num(v.z, -2000, 2000) ? { x: v.x, z: v.z } : null;
}

export function parseMember(v: unknown): CardMember | null {
  if (!obj(v)) return null;
  const id = idOf(v.id), course = courseId(v.course), length = v.length as RoundLength;
  const loaded = course ? cardCourse(course) : null;
  if (!id || !course || !ROUND_LENGTHS.includes(length) || (loaded && loaded.holes.length < length) || !num(v.joined, 0, 1e14)) return null;
  const base = parseAvatar(v.avatar);
  const a = obj(v.avatar) ? v.avatar : {};
  const avatar = base ? withShirtPrint(base, {
    shirtName: text(a.shirtName, 60), shirtSponsor: text(a.shirtSponsor, 40),
    sandbagSponsor: text(a.sandbagSponsor, 40), retrieverSponsor: text(a.retrieverSponsor, 40),
  }) : null;
  return { id, name: text(v.name, 24) || "Player", avatar, course, length, joined: v.joined, timed: v.timed !== false, ...(typeof v.ready === "number" && int(v.ready, 0, 1e6) ? { ready: v.ready } : {}) };
}

export function parseSettings(v: unknown): ThrowSettings | null {
  const parsed = parseAceReplay({ hole: TEST_COURSE.holes[0], settings: v, wind: { x: 0, z: 0 } });
  if (!parsed || !obj(v)) return null;
  return { ...parsed.settings, needsDisc: v.needsDisc === true };
}

export function parseState(v: unknown): CardState | null {
  if (!obj(v)) return null;
  const id = idOf(v.id), lie = point(v.lie), settings = parseSettings(v.settings);
  if (!id || !lie || !settings || !int(v.match, 0, 1e6) || !int(v.index, 0, 17) || !int(v.strokes, 0, 200)) return null;
  if (!Array.isArray(v.scores) || v.scores.length !== v.index || !v.scores.every((s) => int(s, 1, 200))) return null;
  return { id, match: v.match, index: v.index, scores: v.scores as number[], strokes: v.strokes, finished: v.finished === true, lie, settings };
}

const r = (n: number) => Math.round(n * 100) / 100;

export function encodeThrow(t: CardThrow) {
  const { frames, dt, outcome, next, chainHit, basketHit } = t.sim;
  // Keep long flights compact while preserving the contact frame.
  const step = Math.max(1, Math.ceil(frames.length / 240));
  const kept: Frame[] = [];
  const remap = new Map<number, number>();
  frames.forEach((f, i) => {
    if (i % step === 0 || i === frames.length - 1) kept.push(f);
    remap.set(i, kept.length - 1);
  });
  const contact = chainHit?.frame ?? basketHit?.frame;
  return {
    id: t.id, match: t.match, index: t.index, lie: t.lie, settings: t.settings,
    dt: dt * step, outcome, next,
    contact: contact === undefined ? -1 : remap.get(contact) ?? -1,
    frames: kept.flatMap((f) => [r(f.x), r(f.y), r(f.z), r(f.bank), r(f.nose), r(f.heading)]),
  };
}

export function parseThrow(v: unknown): CardThrow | null {
  if (!obj(v)) return null;
  const id = idOf(v.id), lie = point(v.lie), next = point(v.next), settings = parseSettings(v.settings);
  if (!id || !lie || !next || !settings || !int(v.match, 0, 1e6) || !int(v.index, 0, 17) || !num(v.dt, 0.005, 0.5)) return null;
  if (!["landed", "holed", "water", "ob"].includes(v.outcome as string)) return null;
  const raw = v.frames;
  if (!Array.isArray(raw) || raw.length < 12 || raw.length > 6 * 300 || raw.length % 6 || !raw.every((n) => num(n, -2000, 2000))) return null;
  const frames: Frame[] = [];
  for (let i = 0; i < raw.length; i += 6) {
    frames.push({ x: raw[i], y: raw[i + 1], z: raw[i + 2], bank: raw[i + 3], nose: raw[i + 4], heading: raw[i + 5] });
  }
  const contact = int(v.contact, 0, frames.length - 1) ? v.contact : -1;
  return {
    id, match: v.match, index: v.index, lie, settings: { ...settings, needsDisc: false },
    sim: {
      frames, dt: v.dt, outcome: v.outcome as Outcome, rest: next, next, treeHits: 0, carried: 0, message: "",
      ...(contact >= 0 ? { chainHit: { frame: contact, heading: 0, lateral: 0, strength: 0 } } : {}),
    },
  };
}

/** Completed hole scores for a player, including the hole they just finished. */
export const playerScores = (s: CardState) => s.finished ? [...s.scores, s.strokes] : s.scores;
