"use client";

import { useEffect } from "react";
import { DISCS, flightFor, flightLabel, type ThrowSettings } from "@/lib/game/physics";
import { powerPercent } from "@/lib/game/flightScale";
import { clamp, type Hole, type Point } from "@/lib/game/holes";
import StraddleControls from "./StraddleControls";
import PuttingStyleControls from "./PuttingStyleControls";
import { formatFeet, useDistanceUnit } from "@/lib/game/units";

export default function QuickThrowControls({
  settings, onChange, fullscreen, estimatedDistance, hole, lie,
}: {
  settings: ThrowSettings;
  onChange: (patch: Partial<ThrowSettings>) => void;
  fullscreen: boolean;
  estimatedDistance: number;
  hole: Hole;
  lie: Point;
}) {
  const power = powerPercent(settings.velocity);
  const unit = useDistanceUnit();
  const disc = DISCS.find((d) => d.id === settings.discId) ?? DISCS[0];

  function adjust(delta: number) {
    onChange({ launch: clamp(settings.launch + delta, -15, 45) });
  }

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, select, textarea, [contenteditable=true], [role=dialog]")) return;
      event.preventDefault();
      onChange({ launch: clamp(settings.launch + (event.key === "ArrowUp" ? 2 : -2), -15, 45) });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onChange, settings.launch]);

  const arrow = "flex h-9 w-10 items-center justify-center rounded-lg border border-line bg-card text-xl font-bold text-ink hover:border-neon hover:text-neon disabled:opacity-40";

  return (
    <div
      role="group"
      aria-label="Launch angle and power"
      className="absolute left-3 z-10 w-[190px] rounded-xl border border-line bg-desk/90 p-2 text-ink shadow-lg backdrop-blur max-sm:left-2 max-sm:w-[172px]"
      style={{ top: fullscreen ? "calc(52px + env(safe-area-inset-top, 0px) + 78px)" : 76 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label="Selected disc"
        aria-live="polite"
        title="Open disc bag to change disc"
        data-open-disc-bag=""
        onClick={(e) => e.currentTarget.dispatchEvent(new CustomEvent("smdg:open-disc-bag", { bubbles: true }))}
        className="mb-2 flex w-full cursor-pointer items-center gap-2 border-b border-line pb-2 text-left text-xs hover:text-neon focus-visible:outline-2 focus-visible:outline-neon"
      >
        <span aria-hidden="true" className="h-5 w-5 shrink-0 rounded-full border-2 border-black/20" style={{ backgroundColor: settings.needsDisc ? "transparent" : settings.dye?.base ?? disc.color }} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-tight">{settings.needsDisc ? "No disc selected" : disc.type}</span>
          {settings.needsDisc ? <span className="block text-[11px] leading-tight text-muted">Choose a disc</span> : <span className="block text-[11px] leading-tight text-muted">
            <span className="capitalize">{settings.stability}</span> · {flightLabel(flightFor(disc, settings.stability))}
          </span>}
        </span>
        <span aria-hidden="true" className="text-muted">›</span>
      </button>
      <PuttingStyleControls hole={hole} lie={lie} settings={settings} onChange={onChange} />
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs">
          <div className="whitespace-nowrap text-muted">Launch angle</div>
          <div className="font-sport text-base font-semibold">{settings.launch}°</div>
        </div>
        <div className="flex gap-1">
          <button type="button" className={arrow} aria-label="Throw higher" title="Throw higher (↑)" disabled={settings.launch >= 45} onClick={() => adjust(2)}>↑</button>
          <button type="button" className={arrow} aria-label="Throw lower" title="Throw lower (↓)" disabled={settings.launch <= -15} onClick={() => adjust(-2)}>↓</button>
        </div>
      </div>
      <div className="mt-2 border-t border-line pt-2 text-xs">
        <div className="mb-1 flex items-center justify-between gap-1">
          <span className="text-muted">Hyzer / Anhyzer</span>
          <span className="font-sport font-semibold text-neon">
            {settings.hyzer === 0 ? "Flat" : settings.hyzer < 0 ? `Hyzer ${-settings.hyzer}°` : `Anhyzer ${settings.hyzer}°`}
          </span>
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            aria-label="Increase hyzer by 5 degrees"
            title="Add 5° of hyzer"
            disabled={settings.hyzer <= -45}
            onClick={() => onChange({ hyzer: clamp(settings.hyzer - 5, -45, 45) })}
            className={`min-h-9 flex-1 rounded-lg border px-1 py-1 font-semibold disabled:opacity-40 ${settings.hyzer < 0 ? "border-neon bg-neon/15 text-neon" : "border-line bg-card hover:border-neon"}`}
          >
            Hyzer
          </button>
          <button
            type="button"
            aria-label="Increase anhyzer by 5 degrees"
            title="Add 5° of anhyzer"
            disabled={settings.hyzer >= 45}
            onClick={() => onChange({ hyzer: clamp(settings.hyzer + 5, -45, 45) })}
            className={`min-h-9 flex-1 rounded-lg border px-1 py-1 font-semibold disabled:opacity-40 ${settings.hyzer > 0 ? "border-neon bg-neon/15 text-neon" : "border-line bg-card hover:border-neon"}`}
          >
            Anhyzer
          </button>
        </div>
      </div>
      <label className="mt-2 block text-xs">
        <span className="flex items-center justify-between gap-1">
          <span className="text-muted">Power</span>
          <span className="font-sport font-semibold text-neon">{power}% · {Math.round(settings.velocity)} mph</span>
        </span>
        <input
          type="range"
          aria-label="Power"
          aria-valuetext={`${power}% power, ${Math.round(settings.velocity)} mph`}
          className="mt-1 w-full accent-[#3dff6e]"
          min={5}
          max={100}
          step={1}
          value={Math.max(5, power)}
          onChange={(e) => onChange({ velocity: Number(e.target.value) * 0.75 })}
        />
      </label>
      <div className="flex justify-between gap-1 text-[11px]">
        {[50, 75, 100].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={power === value}
            onClick={() => onChange({ velocity: value * 0.75 })}
            className={`flex-1 rounded border px-1 py-1 ${power === value ? "border-neon bg-neon/15 text-neon" : "border-line hover:border-neon"}`}
          >
            {value}%
          </button>
        ))}
      </div>
      <p className={`mt-1 text-[11px] leading-tight ${power >= 100 ? "text-[#ff8f8f]" : power > 75 ? "text-amber-300" : "text-muted"}`}>
        {power >= 100 ? "Maximum power · low control" : power > 75 ? "High power · reduced control" : "Controlled power"}
        {" · "}about {formatFeet(estimatedDistance, unit)}
      </p>
      <StraddleControls hole={hole} lie={lie} settings={settings} onChange={onChange} />
      <button
        type="button"
        aria-controls={fullscreen ? "game-fullscreen-drawer" : undefined}
        onClick={(e) => {
          if (fullscreen) {
            e.currentTarget.dispatchEvent(new CustomEvent("smdg:more-controls", { bubbles: true }));
          } else {
            document.querySelector('[data-game="controls"]')?.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }}
        className="mt-2 w-full cursor-pointer rounded-lg border border-line bg-card px-2 py-2 text-xs font-semibold text-ink hover:border-neon hover:text-neon focus-visible:outline-2 focus-visible:outline-neon"
      >
        More controls
      </button>
    </div>
  );
}
