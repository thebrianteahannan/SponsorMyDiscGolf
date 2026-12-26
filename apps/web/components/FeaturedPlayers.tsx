"use client";

import { useEffect, useState } from "react";
import FeaturedPlayerGroups from "@/components/FeaturedPlayerGroups";
import LocationFilters from "@/components/LocationFilters";
import { regionById } from "@/lib/regions";
import type { FeaturedResponse } from "@/lib/featuredTypes";
import { US_STATES } from "@/lib/usStates";

function weekLabel(week: string) {
  const start = new Date(`${week}T00:00:00Z`);
  const end = new Date(start.getTime() + 6 * 86400000);
  const format = (date: Date) =>
    date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return `${format(start)} – ${format(end)}`;
}

export default function FeaturedPlayers() {
  const [state, setState] = useState("");
  const [region, setRegion] = useState("");
  const [city, setCity] = useState("");
  const [week, setWeek] = useState("");
  const [data, setData] = useState<FeaturedResponse | null>(null);
  const [weeks, setWeeks] = useState<string[]>([]);
  const [currentWeek, setCurrentWeek] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (state) params.set("state", state);
    if (region) params.set("region", region);
    if (city) params.set("city", city);
    if (week) params.set("week", week);
    void fetch(`/api/featured?${params.toString()}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as FeaturedResponse & { error?: string };
        if (!response.ok) throw new Error(result.error || "Could not load featured players.");
        if (controller.signal.aborted) return;
        setData(result);
        setWeeks(result.weeks);
        setCurrentWeek(result.currentWeek);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : "Could not load featured players.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [state, region, city, week]);

  function changeSelection(setValue: (value: string) => void, value: string) {
    setLoading(true);
    setError("");
    setValue(value);
  }

  const selectClass = "mt-1 w-full rounded-xl border border-line bg-inset px-3 py-2 text-ink";
  const stateName = US_STATES.find((item) => item.abbr === state)?.name;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl text-forest-dark">Featured players</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Five pros and five amateurs in the spotlight each week for recent tournament results and growing social momentum.
      </p>

      <div className="mt-8 grid max-w-2xl gap-4 sm:grid-cols-2">
        <label className="text-sm text-ink">
          Location
          <select className={selectClass} value={state} onChange={(event) => {
              setRegion("");
              setCity("");
              changeSelection(setState, event.target.value);
            }}>
            <option value="">United States — national top 5</option>
            {[...US_STATES].sort((a, b) => a.name.localeCompare(b.name)).map((item) => (
              <option key={item.abbr} value={item.abbr}>{item.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-ink">
          Week
          <select className={selectClass} value={week} onChange={(event) => changeSelection(setWeek, event.target.value)}>
            <option value="">Current week</option>
            {weeks.filter((item) => item !== currentWeek).map((item) => (
              <option key={item} value={item}>{weekLabel(item)}</option>
            ))}
          </select>
        </label>
      </div>

      <LocationFilters
        className="mt-4 max-w-2xl sm:grid-cols-2"
        includeState={false}
        value={{ state, region, city }}
        selectClassName={selectClass}
        onChange={(location) => {
          setLoading(true);
          setError("");
          setState(location.state);
          setRegion(location.region);
          setCity(location.city);
        }}
      />

      {loading ? (
        <p role="status" className="mt-8 rounded-2xl border border-line bg-card p-6 text-muted">
          Loading featured players…
        </p>
      ) : error ? (
        <p role="alert" className="mt-8 rounded-2xl border border-line bg-card p-6 text-muted">{error}</p>
      ) : data ? (
        <>
          <h2 className="mt-8 font-display text-2xl text-ink">
            {[city, regionById(region)?.name, stateName ?? "United States"].filter(Boolean).join(" · ")} · {weekLabel(data.week)}
          </h2>
          {data.week !== data.currentWeek ? <p className="mt-1 text-sm text-muted">Archived weekly selection</p> : null}
          <FeaturedPlayerGroups data={data} />
        </>
      ) : null}
    </div>
  );
}
