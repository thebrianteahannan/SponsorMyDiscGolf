"use client";

import { setDistanceUnit, useDistanceUnit, type DistanceUnit } from "@/lib/game/units";

export default function DistanceUnitControl({ compact = false }: { compact?: boolean }) {
  const unit = useDistanceUnit();
  return (
    <div role="group" aria-label="Distance units" className={compact ? "mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-line pt-2" : "mb-5 flex items-center justify-between gap-3 rounded-lg border border-line bg-inset p-3"}>
      <span className={compact ? "w-full text-xs text-muted" : "text-sm font-semibold"}>Distance units</span>
      <div className={`flex gap-1 ${compact ? "w-full" : ""}`}>
        {([["ft", "Feet"], ["m", "Meters"]] as [DistanceUnit, string][]).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={unit === value}
            onClick={() => setDistanceUnit(value)}
            className={`${compact ? "flex-1 px-1 py-1" : "px-3 py-1.5"} rounded-md border text-xs font-semibold ${unit === value ? "border-neon bg-neon/15 text-neon" : "border-line text-muted hover:text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
