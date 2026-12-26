"use client";

import { useId, useMemo, useState } from "react";
import { useRegions } from "@/components/LocationRegion";
import {
  citiesForRegion,
  locationRegion,
  parseLocation,
  regionById,
  regionsForState,
} from "@/lib/regions";
import { US_STATES } from "@/lib/usStates";

const inputClass = "mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2 text-ink";
const states = [...US_STATES].sort((a, b) => a.name.localeCompare(b.name));

export default function LocationPicker({
  label,
  value,
  region,
  onChange,
  compact = false,
}: {
  label: string;
  value: string;
  region?: string;
  onChange: (location: string, region: string) => void;
  compact?: boolean;
}) {
  const version = useRegions();
  const id = useId();
  const parsed = parseLocation(value);
  const [draft, setDraft] = useState<{ source: string; state: string; region: string; city: string } | null>(null);
  const current = draft && draft.source === value ? draft : null;
  const state = current?.state ?? parsed.state;
  const city = current?.city ?? parsed.city;
  const selectedRegion = current?.region ?? locationRegion(value, region)?.id ?? "";

  const cities = useMemo(
    () => citiesForRegion(state, selectedRegion),
    // The version changes when the state's geographic data finishes loading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, selectedRegion, version],
  );

  function change(nextState: string, nextRegion: string, nextCity: string) {
    const location = nextCity
      ? nextState ? `${nextCity}, ${nextState}` : nextCity
      : nextState;
    setDraft({ source: location, state: nextState, region: nextRegion, city: nextCity });
    onChange(location, nextRegion);
  }

  function changeCity(nextCity: string) {
    const inferred = locationRegion(`${nextCity}, ${state}`)?.id ?? "";
    change(state, inferred || selectedRegion, nextCity);
  }

  const controls = (
    <div className={`grid gap-3 ${compact ? "grid-cols-1" : "sm:grid-cols-3"}`}>
      <label className="block text-sm">
        State
        <select
          className={inputClass}
          value={state}
          onChange={(event) => change(event.target.value, "", "")}
        >
          <option value="">Select a state</option>
          {states.map((item) => (
            <option key={item.abbr} value={item.abbr}>{item.name}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Region
        <select
          className={inputClass}
          value={selectedRegion}
          disabled={!state}
          onChange={(event) => {
            const nextRegion = event.target.value;
            if (label === "Hometown") {
              change(state, nextRegion || locationRegion(`${city}, ${state}`)?.id || "", city);
            } else {
              const keep = city && locationRegion(`${city}, ${state}`)?.id === nextRegion;
              change(state, nextRegion, keep ? city : "");
            }
          }}
        >
          <option value="">{state ? "Select a region" : "Select a state first"}</option>
          {regionsForState(state).filter(() => Boolean(state)).map((item) => (
            <option key={item.id} value={item.id}>{item.name}</option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        City
        <input
          className={inputClass}
          list={`${id}-cities`}
          value={city}
          disabled={!state}
          placeholder="Choose or enter a city"
          onChange={(event) => changeCity(event.target.value)}
        />
        <datalist id={`${id}-cities`}>
          {cities.map((item) => <option key={item} value={item} />)}
        </datalist>
      </label>
    </div>
  );

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm">{label}</legend>
      {controls}
      <details className="text-xs text-muted" open={Boolean(value && !parsed.state) || undefined}>
        <summary className="cursor-pointer">Enter a location manually</summary>
        <label className="mt-2 block text-sm">
          {label === "Hometown" ? "Hometown location" : "Tournament location"}
          <input
            className={inputClass}
            maxLength={300}
            value={value}
            placeholder="City, state, or country"
            onChange={(event) => {
              setDraft(null);
              onChange(event.target.value, "");
            }}
          />
        </label>
      </details>
      {selectedRegion && regionById(selectedRegion) && city ? (
        <p className="text-xs text-muted">
          {city}{state ? `, ${state}` : ""} · {regionById(selectedRegion)?.name}
        </p>
      ) : null}
    </fieldset>
  );
}
