"use client";

import { useSyncExternalStore } from "react";
import { WILDLIFE_EVENT, WILDLIFE_LEVELS, setWildlifeLevel, wildlifeLevel } from "@/lib/game/wildlifeAmount";

const subscribe = (listener: () => void) => {
  window.addEventListener(WILDLIFE_EVENT, listener);
  return () => window.removeEventListener(WILDLIFE_EVENT, listener);
};

export default function WildlifeAmount() {
  const level = useSyncExternalStore(subscribe, wildlifeLevel, () => 1 as const);
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink">
      <span>Wildlife</span>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Decrease wildlife" disabled={level === 0} onClick={() => setWildlifeLevel(level - 1)} className="cursor-pointer rounded-md border border-line px-2 py-0.5 disabled:opacity-40">−</button>
        <span className="min-w-12 text-center text-xs font-normal text-muted">{WILDLIFE_LEVELS[level]}</span>
        <button type="button" aria-label="Increase wildlife" disabled={level === 2} onClick={() => setWildlifeLevel(level + 1)} className="cursor-pointer rounded-md border border-line px-2 py-0.5 disabled:opacity-40">+</button>
      </div>
    </div>
  );
}
