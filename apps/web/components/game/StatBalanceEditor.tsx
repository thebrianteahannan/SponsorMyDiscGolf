"use client";

import { useState } from "react";
import type { PlayerSkill } from "@/lib/game/skills";
import { STATS, STAT_KEYS, applyBalance, fitBalance, pointsUsed, shiftStat, type StatBalance, type StatKey } from "@/lib/game/statBalance";
import { formatFeet, useDistanceUnit } from "@/lib/game/units";

export default function StatBalanceEditor({ base, saved, busy, onSave }: {
  base: PlayerSkill;
  saved?: StatBalance;
  busy: boolean;
  onSave: (balance: StatBalance) => void;
}) {
  const unit = useDistanceUnit();
  const [draft, setDraft] = useState<StatBalance | null>(null);
  const current = fitBalance(base, saved);
  const balance = draft ?? current;
  const shown = applyBalance(base, balance);
  const free = -pointsUsed(balance);
  const dirty = STAT_KEYS.some((k) => balance[k] !== current[k]);
  const format = (k: StatKey, v: number) => k === "maxDrive" ? formatFeet(v, unit) : k === "c1" || k === "c2" ? `${v}%` : String(v);
  const step = "h-7 w-7 cursor-pointer rounded border border-line font-bold hover:border-neon disabled:cursor-default disabled:opacity-30";

  return (
    <details data-stat-balance="">
      <summary className="cursor-pointer font-semibold text-neon">Adjust your stats</summary>
      <div className="mt-2 w-80 max-w-full space-y-2">
        <p className="text-xs text-muted">
          Your {base.rating} rating sets your baseline. Raising one stat lowers another, so you always stay within your rating.
        </p>
        {STAT_KEYS.map((k) => {
          const offset = balance[k] ?? 0;
          const down = shiftStat(base, balance, k, -1);
          const up = shiftStat(base, balance, k, 1);
          const change = shown[k] - base[k];
          return (
            <div key={k} data-stat={k} className="flex items-center gap-2">
              <span className="w-24 shrink-0 text-xs">{STATS[k].label}</span>
              <button type="button" aria-label={`Lower ${STATS[k].label}`} disabled={!down} onClick={() => down && setDraft(down)} className={step}>−</button>
              <span className="min-w-0 flex-1 text-center font-sport font-semibold tabular-nums">
                {format(k, shown[k])}
                {offset ? <span className={`ml-1 text-xs ${offset > 0 ? "text-neon" : "text-[#ff8f8f]"}`}>({change > 0 ? "+" : "−"}{format(k, Math.abs(change))})</span> : null}
              </span>
              <button type="button" aria-label={`Raise ${STATS[k].label}`} disabled={!up} onClick={() => up && setDraft(up)} className={step}>+</button>
            </div>
          );
        })}
        <p className="text-xs text-muted" role="status">
          {free > 0 ? `${free} ${free === 1 ? "point" : "points"} free to spend on any stat.` : "All points are in use. Raising a stat takes a point from another."}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy || !dirty} onClick={() => onSave(balance)} className="cursor-pointer rounded bg-neon px-3 py-1 text-xs font-semibold text-desk disabled:opacity-50">Save stats</button>
          <button type="button" disabled={busy || !STAT_KEYS.some((k) => balance[k])} onClick={() => setDraft(fitBalance(base))} className="cursor-pointer rounded border border-line px-3 py-1 text-xs disabled:opacity-50">Reset to baseline</button>
        </div>
      </div>
    </details>
  );
}
