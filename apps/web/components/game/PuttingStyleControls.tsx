"use client";

import { DISCS, type ThrowSettings } from "@/lib/game/physics";
import { distance, basketOf, type Hole, type Point } from "@/lib/game/holes";
import { isPutting } from "@/lib/game/puttingFlight";

export default function PuttingStyleControls({ hole, lie, settings, onChange }: {
  hole: Hole;
  lie: Point;
  settings: ThrowSettings;
  onChange: (patch: Partial<ThrowSettings>) => void;
}) {
  const disc = DISCS.find((d) => d.id === settings.discId);
  if (!isPutting(distance(lie, basketOf(hole)), settings, disc?.type)) return null;

  const button = (active: boolean) =>
    `cursor-pointer rounded border px-1 py-1.5 text-[11px] font-semibold leading-tight ${
      active ? "border-neon bg-neon/15 text-neon" : "border-line bg-card text-ink hover:border-neon"
    }`;

  return (
    <div role="group" aria-label="Putting style" className="mb-2 border-b border-line pb-2 text-xs">
      <div className="mb-1 text-muted">Putting style</div>
      <div role="group" aria-label="Putting stance" className="grid grid-cols-3 gap-1">
        {([
          ["stagger", "Stagger"],
          ["straddle", "Straddle"],
          ["turbo", "Turbo"],
        ] as const).map(([value, label]) => {
          const active = (settings.puttingStance ?? "stagger") === value;
          return (
            <button key={value} type="button" aria-pressed={active} className={button(active)}
              title={value === "turbo" ? "Turbo putt" : `${label} stance`}
              onClick={() => onChange({ puttingStance: value, style: "backhand" })}>
              {label}
            </button>
          );
        })}
      </div>
      <div role="group" aria-label="Putting release" className="mt-1 grid grid-cols-2 gap-1">
        {([
          ["push", "Push putt"],
          ["spin", "Spin putt"],
        ] as const).map(([value, label]) => {
          const active = (settings.puttingRelease ?? "push") === value;
          return (
            <button key={value} type="button" aria-pressed={active} className={button(active)}
              onClick={() => onChange({ puttingRelease: value, style: "backhand" })}>
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
