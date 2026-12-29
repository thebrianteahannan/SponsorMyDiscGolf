"use client";

import { useSyncExternalStore } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_AVATAR, type Avatar } from "@/lib/game/avatar";
import {
  CARD_COLORS, CARD_SIZE, cardCourse, encodeThrow, newCardCode, parseMember, parseState, parseThrow, rememberCourse, validCode,
  type CardMember, type CardState, type CardThrow,
} from "@/lib/game/multiplayer";
import type { GameCourse, Point } from "@/lib/game/holes";
import type { Simulation, ThrowSettings } from "@/lib/game/physics";
import { startRound, type CourseRound, type RoundLength } from "@/lib/game/rounds";

export type CardPlayer = CardMember & { color: string; state: CardState | null; self: boolean };
export type CardView = { code: string; course: GameCourse; length: RoundLength; match: number; players: CardPlayer[]; host: boolean; watching: string | null; timed: boolean };

const SAVED = "smdg-game-card";
type Saved = { code: string; id: string; name: string; joined: number; match: number; scores: number[] };

let client: SupabaseClient | null = null;
let channel: RealtimeChannel | null = null;
let me: CardMember | null = null;
let code = "";
let match = 0;
let members: CardMember[] = [];
const states = new Map<string, CardState>();
let local: CardState | null = null;
let view: CardView | null = null;
const listeners = new Set<() => void>();
const throwListeners = new Set<(t: CardThrow) => void>();
let sendTimer = 0;
let lastSent = 0;
let heartbeat = 0;
let watching: string | null = null;

async function realtime() {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Multiplayer is unavailable right now.");
  const { createClient } = await import("@supabase/supabase-js");
  client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "smdg-card-auth" } });
  return client;
}

function publish() {
  const course = me && cardCourse(me.course);
  if (!me || !course) view = null;
  else {
    const all = [me, ...members.filter((m) => m.id !== me!.id)].sort((a, b) => a.joined - b.joined || a.id.localeCompare(b.id));
    view = {
      code, course, length: me.length, match, host: all[0].id === me.id, timed: all[0].timed !== false,
      watching: watching && all.some((m) => m.id === watching) ? watching : null,
      players: all.map((m, i) => ({
        ...m, self: m.id === me!.id, color: CARD_COLORS[i % CARD_COLORS.length],
        state: m.id === me!.id ? local : states.get(m.id) ?? null,
      })),
    };
  }
  listeners.forEach((l) => l());
}

function send(event: string, payload: object) {
  void channel?.send({ type: "broadcast", event, payload });
}

function flush() {
  window.clearTimeout(sendTimer);
  sendTimer = 0;
  if (!local) return;
  lastSent = Date.now();
  send("state", local);
}

function save() {
  if (!me) return;
  const saved: Saved = { code, id: me.id, name: me.name, joined: me.joined, match, scores: local?.scores ?? [] };
  try { sessionStorage.setItem(SAVED, JSON.stringify(saved)); } catch { /* The card still works for this visit. */ }
}

function membersOf(ch: RealtimeChannel) {
  return Object.values(ch.presenceState()).flatMap((list) => {
    const m = parseMember(list[list.length - 1]);
    return m ? [m] : [];
  });
}

async function open(next: string, id: string) {
  const sb = await realtime();
  const ch = sb.channel(`smdg-card-${next}`, { config: { presence: { key: id }, broadcast: { self: false } } });
  ch.on("presence", { event: "sync" }, () => {
    if (channel !== ch) return;
    const before = members.length;
    members = membersOf(ch).filter((m) => m.course === me?.course && m.length === me?.length);
    for (const key of [...states.keys()]) if (!members.some((m) => m.id === key)) states.delete(key);
    if (members.length > before) flush();
    publish();
  });
  ch.on("broadcast", { event: "state" }, ({ payload }) => {
    const s = parseState(payload);
    if (channel !== ch || !s || s.id === me?.id) return;
    if (s.match > match) match = s.match;
    states.set(s.id, s);
    publish();
  });
  ch.on("broadcast", { event: "throw" }, ({ payload }) => {
    const t = parseThrow(payload);
    if (channel === ch && t && t.id !== me?.id && t.match === match) throwListeners.forEach((l) => l(t));
  });
  ch.on("broadcast", { event: "hello" }, () => { if (channel === ch) flush(); });
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("Could not connect to the card. Try again.")), 10000);
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        window.clearTimeout(timer); resolve();
        if (channel === ch && me) void ch.track(me);
      }
      else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        window.clearTimeout(timer);
        reject(new Error("Could not connect to the card. Try again."));
      }
    });
  }).catch(async (e) => { await sb.removeChannel(ch); throw e; });
  return ch;
}

const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

async function enter(ch: RealtimeChannel, next: string, member: CardMember) {
  channel = ch; code = next; me = member; members = []; local = null; states.clear();
  await ch.track(member);
  members = membersOf(ch).filter((m) => m.course === member.course && m.length === member.length);
  send("hello", {});
  heartbeat = window.setInterval(flush, 4000);
  publish();
  save();
}

function avatarFor(avatar: Avatar | null | undefined, name: string, seed: number): Avatar {
  return avatar ?? { ...DEFAULT_AVATAR, shirt: CARD_COLORS[seed % CARD_COLORS.length], shirtName: name };
}

async function courseForCard(id: string) {
  const known = cardCourse(id);
  if (known) return known;
  const response = await fetch("/api/game/courses", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
  const data = await response.json() as { course?: GameCourse; error?: string };
  if (!response.ok || !data.course?.holes?.length) throw new Error(data.error || "Could not load that card's course.");
  rememberCourse(data.course);
  return data.course;
}

export async function hostCard(course: GameCourse, length: RoundLength, name: string, avatar: Avatar | null, timed = true) {
  rememberCourse(course);
  await leaveCard();
  const id = crypto.randomUUID(), next = newCardCode();
  const ch = await open(next, id);
  match = 0;
  await enter(ch, next, { id, name, avatar: avatarFor(avatar, name, 0), course: course.id, length, joined: Date.now(), timed });
  return startRound(course, length)!;
}

export async function joinCard(next: string, name: string, avatar: Avatar | null, saved?: Saved): Promise<CourseRound> {
  if (!validCode(next)) throw new Error("Enter the 5-character invite code.");
  await leaveCard();
  const id = saved?.id ?? crypto.randomUUID();
  const ch = await open(next, id);
  let found: CardMember[] = [];
  for (let i = 0; i < 12 && !found.length; i++) {
    await wait(150);
    found = membersOf(ch).filter((m) => m.id !== id);
  }
  const fail = async (message: string) => { await client?.removeChannel(ch); throw new Error(message); };
  if (!found.length) return fail("No card was found with that code.");
  if (found.length >= CARD_SIZE) return fail(`That card is full. Cards hold up to ${CARD_SIZE} players.`);
  const host = [...found].sort((a, b) => a.joined - b.joined)[0];
  let course: GameCourse;
  try { course = await courseForCard(host.course); }
  catch (e) { return fail(e instanceof Error ? e.message : "Could not load that card's course."); }
  if (course.holes.length < host.length) return fail("That card's course is missing holes.");
  match = saved?.match ?? 0;
  await enter(ch, next, {
    id, name, avatar: avatarFor(avatar, name, found.length), course: course.id, length: host.length, joined: saved?.joined ?? Date.now(), timed: host.timed !== false,
  });
  for (let i = 0; i < 15 && !states.size; i++) {
    if (i % 5 === 4) send("hello", {});
    await wait(100);
  }
  const round = startRound(course, host.length)!;
  if (saved && saved.match === match && saved.scores.length < round.holes.length) {
    return { ...round, index: saved.scores.length, scores: saved.scores };
  }
  if ([...states.values()].some((s) => s.match === match && s.index > 0)) {
    await leaveCard();
    throw new Error("That card has already moved past the first hole.");
  }
  return round;
}

export async function leaveCard(keep = false) {
  const ch = channel;
  channel = null; me = null; members = []; local = null; states.clear(); watching = null;
  window.clearTimeout(sendTimer); window.clearInterval(heartbeat);
  sendTimer = 0;
  if (!keep) try { sessionStorage.removeItem(SAVED); } catch { /* Ignore unavailable storage. */ }
  publish();
  if (ch) await client?.removeChannel(ch);
}

export function savedCard(): Saved | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(SAVED) ?? "null") as Saved | null;
    return v && validCode(v.code) && Array.isArray(v.scores) ? v : null;
  } catch { return null; }
}

/** Marks this player ready for the current match. The throw clock waits until every player is ready. */
export function setCardReady(ready: boolean) {
  if (!me || !channel) return;
  const next = ready ? match : undefined;
  if (me.ready === next) return;
  me = { ...me, ready: next };
  void channel.track(me);
  publish();
}

export function updateCardAvatar(avatar: Avatar | null) {
  if (!me || !channel || !avatar || JSON.stringify(avatar) === JSON.stringify(me.avatar)) return;
  me = { ...me, avatar };
  void channel.track(me);
  publish();
}

export function nextMatch() {
  match += 1;
  local = null;
  publish();
  return match;
}

type LocalUpdate = Omit<CardState, "id" | "match">;

export function reportCard(update: LocalUpdate, forMatch: number) {
  if (!me || forMatch !== match) return;
  const prev = local;
  local = { ...update, id: me.id, match };
  const major = !prev || prev.index !== local.index || prev.strokes !== local.strokes || prev.finished !== local.finished ||
    prev.lie.x !== local.lie.x || prev.lie.z !== local.lie.z || prev.settings.needsDisc !== local.settings.needsDisc;
  if (major) { flush(); publish(); save(); }
  else if (!sendTimer) sendTimer = window.setTimeout(flush, Math.max(0, 200 - (Date.now() - lastSent)));
}

export function reportThrow(lie: Point, settings: ThrowSettings, sim: Simulation) {
  if (!me || !local || sim.lightning?.target === "player" || sim.frames.length < 2) return;
  send("throw", encodeThrow({ id: me.id, match, index: local.index, lie, settings, sim }));
}

export function onCardThrow(listener: (t: CardThrow) => void) {
  throwListeners.add(listener);
  return () => { throwListeners.delete(listener); };
}

export const watchedPlayer = () => watching;
export function watchPlayer(id: string | null) {
  watching = id;
  publish();
}

export const currentCard = () => view;
export const localCard = () => local;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const useCard = () => useSyncExternalStore(subscribe, currentCard, () => null);
