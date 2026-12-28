"use client";

import { createContext } from "react";
import { parseHole, type Hole } from "@/lib/game/holes";
import { ROUND_LENGTHS, TEST_COURSE, startRound, type CourseRound, type RoundLength } from "@/lib/game/rounds";

const KEY = "smdg-game-return-hole";
const ROUND_KEY = "smdg-game-return-round";
let tracked: CourseRound | null = null;

export function trackRound(round: CourseRound | null) {
  tracked = round;
  return () => { if (tracked === round) tracked = null; };
}

function parseRound(raw: string | null, hole: Hole | null): CourseRound | null {
  if (!raw || !hole) return null;
  const v = JSON.parse(raw) as { course?: string; length?: RoundLength; scores?: unknown };
  if (v.course !== TEST_COURSE.id || !v.length || !ROUND_LENGTHS.includes(v.length) || !Array.isArray(v.scores)) return null;
  const round = startRound(TEST_COURSE, v.length);
  const scores = v.scores.filter((n): n is number => Number.isInteger(n) && n > 0 && n < 100);
  if (!round || scores.length !== v.scores.length || round.holes[scores.length]?.id !== hole.id) return null;
  return { ...round, index: scores.length, scores };
}
export const GameHoleContext = createContext<Hole | null>(null);
export const RETURN_GAME = "/game?playAs=me";

export function returnsToGame() {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("returnTo") === "game";
}

export function saveReturnHole(hole: Hole | null) {
  try {
    if (hole) window.sessionStorage.setItem(KEY, JSON.stringify(hole));
    else window.sessionStorage.removeItem(KEY);
    if (hole && tracked && tracked.holes[tracked.index].id === hole.id) {
      window.sessionStorage.setItem(ROUND_KEY, JSON.stringify({ course: tracked.course.id, length: tracked.holes.length, scores: tracked.scores }));
    } else window.sessionStorage.removeItem(ROUND_KEY);
  } catch {
    // The game can still open on the starter hole.
  }
}

let current: { hole: Hole | null; selectSelf: boolean; round: CourseRound | null } | null = null;
let cleanup = 0;

export function getGameReturn() {
  if (typeof window === "undefined") return null;
  if (current) return current;
  if (new URLSearchParams(window.location.search).get("playAs") !== "me") return null;
  let hole: Hole | null = null;
  let round: CourseRound | null = null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    hole = raw ? parseHole(JSON.parse(raw)) : null;
    window.sessionStorage.removeItem(KEY);
    const savedRound = window.sessionStorage.getItem(ROUND_KEY);
    window.sessionStorage.removeItem(ROUND_KEY);
    round = parseRound(savedRound, hole);
  } catch {
    // Use the starter hole if the saved hole is unavailable.
  }
  current = { hole, selectSelf: true, round };
  window.history.replaceState(window.history.state, "", "/game");
  return current;
}

export function retainGameReturn() {
  window.clearTimeout(cleanup);
}

export function clearGameReturn() {
  window.clearTimeout(cleanup);
  cleanup = window.setTimeout(() => {
    current = null;
  }, 0);
}
