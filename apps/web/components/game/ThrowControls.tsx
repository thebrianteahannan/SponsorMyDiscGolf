"use client";

import {
  DISCS, flightFor, flightLabel,
  type DiscType, type Stability, type ThrowSettings,
} from "@/lib/game/physics";
import { canChoosePutt } from "@/lib/game/upshots";
import { SHORT_GAME } from "@/lib/game/shortGame";
import { clamp } from "@/lib/game/holes";
import DyePicker from "./DyePicker";
import { powerPercent } from "@/lib/game/flightScale";
import { PlayerSkillsPanel } from "./PlayerSkills";
import DistanceUnitControl from "./DistanceUnitControl";
import { formatFeet, useDistanceUnit } from "@/lib/game/units";

const TYPES: DiscType[] = ["Putter", "Approach", "Midrange", "Fairway", "Driver"];

export function Slider({
  label, value, min, max, step = 1, display, onChange, disabled = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display?: string;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 flex items-center justify-between gap-2">
        <span className="text-ink">{label}</span>
        <span className="font-sport font-semibold text-neon">{display ?? value}</span>
      </span>
      <input
        type="range"
        className="w-full accent-[#3dff6e] disabled:opacity-40"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export default function ThrowControls({
  settings,
  onChange,
  disabled,
  estimatedDistance,
  remaining,
  flying,
}: {
  settings: ThrowSettings;
  onChange: (patch: Partial<ThrowSettings>) => void;
  disabled: boolean;
  estimatedDistance: number;
  remaining?: number;
  flying?: boolean;
}) {
  const unit = useDistanceUnit();
  const disc = DISCS.find((d) => d.id === settings.discId) ?? DISCS[0];
  const flight = flightFor(disc, settings.stability);
  const aim = ((settings.aim + 180) % 360 + 360) % 360 - 180;

  return (
    <>
    <DistanceUnitControl />
    <fieldset disabled={flying ?? disabled} className="min-w-0"><PlayerSkillsPanel /></fieldset>
    <fieldset disabled={disabled} className="space-y-5 disabled:opacity-70">
      <div>
        <h2 className="mb-2 font-display text-xl">Choose your disc</h2>
        <div className="flex flex-wrap gap-1">
          {TYPES.map((type) => (
            <button
              type="button"
              key={type}
              aria-pressed={!settings.needsDisc && disc.type === type}
              onClick={() => {
                if (settings.needsDisc || disc.type !== type) onChange({ discId: DISCS.find((d) => d.type === type)!.id });
              }}
              className={`flex-auto whitespace-nowrap rounded-md border px-2 py-2 text-xs font-semibold ${
                !settings.needsDisc && disc.type === type ? "border-neon bg-neon/15 text-neon" : "border-line text-muted hover:text-ink"
              }`}
            >
              {type}
            </button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {DISCS.filter((d) => d.type === disc.type).map((d) => (
            <button
              type="button"
              key={d.id}
              aria-pressed={!settings.needsDisc && d.id === disc.id}
              onClick={() => onChange({ discId: d.id })}
              className={`rounded-lg border p-2 text-left text-sm ${
                !settings.needsDisc && d.id === disc.id ? "border-neon bg-neon/10" : "border-line hover:border-muted"
              }`}
            >
              <span className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: d.color }} />
                {d.type}
              </span>
              <span className="mt-1 block font-sport text-lg font-bold">{flightLabel(flightFor(d, settings.stability))}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1 text-center">
          {([
            ["Speed", flight.speed],
            ["Glide", flight.glide],
            ["Turn", flight.turn],
            ["Fade", flight.fade],
          ] as const).map(([label, value]) => (
            <div key={label} className="rounded-md bg-inset py-1.5">
              <div className="font-sport text-lg font-bold">{value}</div>
              <div className="text-xs text-muted">{label}</div>
            </div>
          ))}
        </div>
        <div className="mt-3">
          <p className="mb-1 text-sm">Stability</p>
          <div className="grid grid-cols-3 gap-1">
            {(["understable", "stock", "overstable"] as Stability[]).map((s) => (
              <button
                type="button"
                key={s}
                aria-pressed={settings.stability === s}
                onClick={() => onChange({ stability: s })}
                className={`rounded-md border px-1 py-2 text-xs font-semibold capitalize ${
                  settings.stability === s ? "border-neon bg-neon/15 text-neon" : "border-line text-muted hover:text-ink"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      <DyePicker selected={settings.dye} onChange={(dye) => onChange({ dye })} />

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl">Throw settings</h2>
          <select
            aria-label="Throw style"
            value={settings.style}
            onChange={(e) => onChange({ style: e.target.value as ThrowSettings["style"], puttType: undefined })}
            className="rounded-md border border-line bg-inset px-2 py-1 text-sm"
          >
            <option value="backhand">Right-hand backhand</option>
            <option value="forehand">Right-hand forehand</option>
          </select>
        </div>
        {remaining !== undefined && canChoosePutt(remaining) ? (
          <div role="group" aria-label="Putting option">
            <p className="mb-2 text-sm">Throw or putt</p>
            <div className="grid grid-cols-2 gap-1">
              {([
                ...SHORT_GAME,
                { value: undefined, label: "Normal throw" },
              ] as const).map((option) => (
                <button
                  type="button"
                  key={option.label}
                  aria-pressed={settings.puttType === option.value}
                  onClick={() => onChange(option.value === "short" ? {
                    puttType: "short",
                    throwType: undefined,
                    launch: 8,
                    hyzer: -5,
                    velocity: Math.round(clamp(12 + remaining * 0.65, 15, 50)),
                    ...(settings.needsDisc || disc.type === "Putter" || disc.type === "Approach" || disc.type === "Midrange" ? {} : { discId: "approach" }),
                  } : option.value ? {
                    puttType: option.value,
                    throwType: undefined,
                    style: "backhand",
                    ...(settings.needsDisc || disc.type === "Putter" || disc.type === "Approach" ? {} : { discId: "putter" }),
                  } : { puttType: undefined })}
                  className={`rounded-md border px-2 py-2 text-xs font-semibold ${option.value ? "" : "col-span-2"} ${
                    settings.puttType === option.value ? "border-neon bg-neon/15 text-neon" : "border-line text-muted hover:text-ink"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div>
          <Slider label="Aim" min={-180} max={180} step={0.5} value={aim} display={`${aim.toFixed(1)}°`} onChange={(v) => onChange({ aim: v })} />
          <div className="mt-1 flex justify-between gap-2">
            <button type="button" className="rounded border border-line px-3 py-1 text-xs" onClick={() => onChange({ aim: ((aim - 0.5 + 540) % 360) - 180 })}>← Left 0.5°</button>
            <button type="button" className="rounded border border-line px-3 py-1 text-xs" onClick={() => onChange({ aim: ((aim + 0.5 + 540) % 360) - 180 })}>Right 0.5° →</button>
          </div>
        </div>
        <div>
          <Slider label="Power (exit velocity)" min={3} max={75} step={0.5} value={settings.velocity} display={`${powerPercent(settings.velocity)}% · ${Math.round(settings.velocity * 10) / 10} mph`} onChange={(v) => onChange({ velocity: v })} />
          <p className="mt-1 text-xs text-muted">Estimated distance: <span className="font-semibold text-ink">about {formatFeet(estimatedDistance, unit)}</span></p>
        </div>
        <Slider label="Launch angle" min={-15} max={45} value={settings.launch} display={`${settings.launch}°`} onChange={(v) => onChange({ launch: v })} />
        <Slider
          label="Hyzer / Anhyzer"
          min={-45}
          max={45}
          value={settings.hyzer}
          display={settings.hyzer === 0 ? "Flat" : settings.hyzer < 0 ? `Hyzer ${-settings.hyzer}°` : `Anhyzer ${settings.hyzer}°`}
          onChange={(v) => onChange({ hyzer: v })}
        />
        <p className="text-xs text-muted">For a roller, use at least 35° of anhyzer and a low or downward launch angle.</p>
        <Slider
          label="Nose angle"
          min={-10}
          max={15}
          value={settings.nose}
          display={settings.nose === 0 ? "Level" : settings.nose < 0 ? `Nose down ${-settings.nose}°` : `Nose up ${settings.nose}°`}
          onChange={(v) => onChange({ nose: v })}
        />
        <Slider label="Spin" min={20} max={100} step={5} value={settings.spin} display={`${settings.spin}%`} onChange={(v) => onChange({ spin: v })} />
      </div>
    </fieldset>
    </>
  );
}
