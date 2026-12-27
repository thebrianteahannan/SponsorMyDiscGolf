"use client";

import { setDistanceUnit, useDistanceUnit, type DistanceUnit } from "@/lib/game/units";

export default function DistanceUnitControl() {
  const unit = useDistanceUnit();
  return (
    <div role="group" aria-label="Distance units" className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-line bg-inset p-3">
      <span className="text-sm font-semibold">Distance units</span>
      <div className="flex gap-1">
        {([["ft", "Feet"], ["m", "Meters"]] as [DistanceUnit, string][]).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={unit === value}
            onClick={() => setDistanceUnit(value)}
            className={`rounded-md border px-3 py-1.5 text-xs font-semibold ${unit === value ? "border-neon bg-neon/15 text-neon" : "border-line text-muted hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
