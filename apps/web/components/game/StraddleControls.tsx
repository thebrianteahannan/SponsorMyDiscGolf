"use client";

import type { Hole, Point } from "@/lib/game/holes";
import type { ThrowSettings } from "@/lib/game/physics";
import { getStraddle, type StraddleSide } from "@/lib/game/straddle";
import { getLowBranches } from "@/lib/game/lowBranches";

export default function StraddleControls({ hole, lie, settings, onChange }: {
  hole: Hole;
  lie: Point;
  settings: ThrowSettings;
  onChange: (patch: Partial<ThrowSettings>) => void;
}) {
  const active = getStraddle(hole, lie, settings);
  const stance = active ?? getStraddle(hole, lie, settings, true);
  const low = getLowBranches(hole, lie, settings);
  if (!stance && !low) return null;
  return (
    <div role="group" aria-label={stance ? "Straddle stance" : "Kneeling stance"} className="mt-2 border-t border-line pt-2 text-xs">
      <div className="mb-1 font-semibold">{stance ? (active ? "Tree at your lie" : "Tree ahead") : "Low branches overhead"}</div>
      {stance ? (
        <div className="flex gap-1">
          {([-1, 1] as StraddleSide[]).map((side) => (
            <button
              key={side}
              type="button"
              aria-pressed={active?.side === side}
              onClick={() => onChange({ straddle: { side, x: lie.x, z: lie.z } })}
              className={`flex-1 rounded border px-1 py-1.5 ${active?.side === side ? "border-neon bg-neon/15 text-neon" : "border-line hover:border-neon"}`}
            >
              {side < 0 ? "← Left" : "Right →"}
            </button>
          ))}
        </div>
      ) : null}
      <p className="mt-1 text-[11px] leading-tight text-muted">
        {low ? "Kneeling under the branches" : active ? "Straddle stance · reduced distance and control" : "Choose a side to straddle around the tree"}
      </p>
      {low ? (
        <div className="mt-1 flex gap-1">
          <button
            type="button"
            aria-pressed={settings.throwType === "air" && settings.launch === 0 && settings.hyzer === 0}
            onClick={() => onChange({ throwType: "air", puttType: undefined, launch: 0, hyzer: 0, nose: 0 })}
            className={`flex-1 rounded border px-1 py-1.5 ${settings.throwType === "air" && settings.launch === 0 && settings.hyzer === 0 ? "border-neon bg-neon/15 text-neon" : "border-line hover:border-neon"}`}
          >
            Low throw
          </button>
          <button
            type="button"
            aria-pressed={settings.throwType === "skip"}
            onClick={() => onChange({
              throwType: "skip",
              puttType: undefined,
              launch: 0,
              hyzer: -10,
              nose: 0,
            })}
            className={`flex-1 rounded border px-1 py-1.5 ${settings.throwType === "skip" ? "border-neon bg-neon/15 text-neon" : "border-line hover:border-neon"}`}
          >
            Skip throw
          </button>
        </div>
      ) : null}
    </div>
  );
}
