"use client";

import { createContext } from "react";
import { parseHole, type Hole } from "@/lib/game/holes";

const KEY = "smdg-game-return-hole";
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
  } catch {
    // The game can still open on the starter hole.
  }
}

let current: { hole: Hole | null; selectSelf: boolean } | null = null;
let cleanup = 0;

export function getGameReturn() {
  if (typeof window === "undefined") return null;
  if (current) return current;
  if (new URLSearchParams(window.location.search).get("playAs") !== "me") return null;
  let hole: Hole | null = null;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    hole = raw ? parseHole(JSON.parse(raw)) : null;
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Use the starter hole if the saved hole is unavailable.
  }
  current = { hole, selectSelf: true };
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
