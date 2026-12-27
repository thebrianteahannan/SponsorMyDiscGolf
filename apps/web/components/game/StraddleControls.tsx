"use client";

import type { Hole, Point } from "@/lib/game/holes";
import type { ThrowSettings } from "@/lib/game/physics";
import { getStraddle, type StraddleSide } from "@/lib/game/straddle";

export default function StraddleControls({ hole, lie, settings, onChange }: {
  hole: Hole;
  lie: Point;
  settings: ThrowSettings;
  onChange: (patch: Partial<ThrowSettings>) => void;
}) {
  const stance = getStraddle(hole, lie, settings);
  if (!stance) return null;
  return (
    <div role="group" aria-label="Straddle stance" className="mt-2 border-t border-line pt-2 text-xs">
      <div className="mb-1 font-semibold">Tree at your lie</div>
      <div className="flex gap-1">
        {([-1, 1] as StraddleSide[]).map((side) => (
          <button
            key={side}
            type="button"
            aria-pressed={stance.side === side}
            onClick={() => onChange({ straddle: { side, x: lie.x, z: lie.z } })}
            className={`flex-1 rounded border px-1 py-1.5 ${stance.side === side ? "border-neon bg-neon/15 text-neon" : "border-line hover:border-neon"}`}
          >
            {side < 0 ? "← Left" : "Right →"}
          </button>
        ))}
      </div>
      <p className="mt-1 text-[11px] leading-tight text-muted">
        Straddle stance · reduced distance and control
      </p>
    </div>
  );
}
