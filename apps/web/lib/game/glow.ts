export type GlowMode = "off" | "glow" | "white";
const KEY = "smdg-game-glow";
export const GLOW_EVENT = "smdg:glow";

export function glowMode(): GlowMode {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "glow" || v === "white" ? v : "off";
  } catch { return "off"; }
}

export function setGlowMode(mode: GlowMode) {
  try { window.localStorage.setItem(KEY, mode); } catch { /* Ignore unavailable storage. */ }
  window.dispatchEvent(new Event(GLOW_EVENT));
}
