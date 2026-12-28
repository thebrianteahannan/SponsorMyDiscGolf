"use client";

import { useSyncExternalStore } from "react";
import { GLOW_EVENT, glowMode, setGlowMode, type GlowMode } from "@/lib/game/glow";

const subscribe = (l: () => void) => { window.addEventListener(GLOW_EVENT, l); return () => window.removeEventListener(GLOW_EVENT, l); };

export default function GlowToggle() {
  const mode = useSyncExternalStore(subscribe, glowMode, () => "off" as GlowMode);
  return (
    <label className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink">
      Glow golf
      <select data-glow-mode="" value={mode} onChange={(e) => setGlowMode(e.target.value as GlowMode)} className="min-w-0 rounded-md border border-line bg-inset px-2 py-1 text-xs font-normal">
        <option value="off">Off</option>
        <option value="glow">On · glow basket</option>
        <option value="white">On · white basket light</option>
      </select>
    </label>
  );
}
