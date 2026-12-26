"use client";

import { useMemo } from "react";
import { useRegions } from "@/components/LocationRegion";
import {
  citiesForRegion,
  locationRegion,
  normalizeCity,
  parseLocation,
  regionById,
  regionsForState,
  type LocationValue,
} from "@/lib/regions";
import { US_STATES } from "@/lib/usStates";

const states = [...US_STATES].sort((a, b) => a.name.localeCompare(b.name));

export default function LocationFilters({
  value,
  onChange,
  locations,
  includeState = true,
  allStatesLabel = "All states",
  className = "",
  selectClassName = "mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2 text-ink",
}: {
  value: LocationValue;
  onChange: (value: LocationValue) => void;
  locations?: { location: string; region?: string }[];
  includeState?: boolean;
  allStatesLabel?: string;
  className?: string;
  selectClassName?: string;
}) {
  const version = useRegions();

  const regions = useMemo(() => {
    const all = regionsForState(value.state);
    if (!locations) return all;
    const used = new Set(locations.map((item) => locationRegion(item.location, item.region)?.id));
    return all.filter((region) => used.has(region.id) || region.id === value.region);
  }, [value.state, value.region, locations, version]);

  const cities = useMemo(() => {
    const names = new Map<string, string>();
    const add = (city: string) => {
      const key = normalizeCity(city);
      if (key && !names.has(key)) names.set(key, city);
    };
    if (locations) {
      for (const item of locations) {
        const place = parseLocation(item.location);
        if (value.state && place.state !== value.state) continue;
        if (value.region && locationRegion(item.location, item.region)?.id !== value.region) continue;
        add(place.city);
      }
    } else {
      citiesForRegion(value.state || regionById(value.region)?.state || "", value.region).forEach(add);
    }
    if (value.city) add(value.city);
    return [...names.values()].sort((a, b) => a.localeCompare(b));
  }, [value.state, value.region, value.city, locations, version]);

  const cityValue = cities.find((city) => normalizeCity(city) === normalizeCity(value.city)) ?? "";

  function chooseCity(city: string) {
    let region = value.region;
    if (city && !region) {
      const state = value.state;
      if (state) {
        const item = locations?.find((entry) => normalizeCity(parseLocation(entry.location).city) === normalizeCity(city));
        region = locationRegion(`${city}, ${state}`, item?.region)?.id ?? "";
      }
    }
    onChange({ ...value, region, city });
  }

  return (
    <div className={`grid gap-3 sm:grid-cols-3 ${className}`}>
      {includeState ? (
        <label className="block text-sm">
          State
          <select
            className={selectClassName}
            value={value.state}
            onChange={(event) => onChange({ state: event.target.value, region: "", city: "" })}
          >
            <option value="">{allStatesLabel}</option>
            {states.map((state) => (
              <option key={state.abbr} value={state.abbr}>{state.name}</option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="block text-sm">
        Region
        <select
          className={selectClassName}
          value={value.region}
          onChange={(event) => {
            const region = event.target.value;
            onChange({
              state: value.state || regionById(region)?.state || "",
              region,
              city: "",
            });
          }}
        >
          <option value="">All regions</option>
          {regions.map((region) => (
            <option key={region.id} value={region.id}>
              {region.name}{value.state ? "" : ` (${region.state})`}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        City
        <select
          className={selectClassName}
          value={cityValue}
          onChange={(event) => chooseCity(event.target.value)}
        >
          <option value="">{!value.state && !locations ? "Select a state or region first" : "All cities"}</option>
          {cities.map((city) => (
            <option key={city} value={city}>{city}</option>
          ))}
        </select>
      </label>
    </div>
  );
}
