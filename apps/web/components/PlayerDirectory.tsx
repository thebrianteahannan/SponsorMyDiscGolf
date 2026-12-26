"use client";

import { useEffect, useMemo, useState } from "react";
import DiscLoader from "@/components/DiscLoader";
import LocationFilters from "@/components/LocationFilters";
import { useRegions } from "@/components/LocationRegion";
import PlayerCard from "@/components/PlayerCard";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { filterPlayers } from "@/lib/storage";
import { DIVISIONS, EMPTY_FILTERS, type PlayerFilters, type PlayerProfile } from "@/lib/types";

export default function PlayerDirectory() {
  useBrowserStorage();
  const regionVersion = useRegions();
  const [filters, setFilters] = useState<PlayerFilters>(EMPTY_FILTERS);
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const results = useMemo(() => filterPlayers(players, filters), [players, filters, regionVersion]);
  const locations = useMemo(() => players.map((player) => ({ location: player.hometown, region: player.region })), [players]);

  useEffect(() => {
    void fetch("/api/players")
      .then(async (response) => {
        const data = (await response.json()) as { players?: PlayerProfile[]; error?: string };
        if (!response.ok) throw new Error(data.error ?? "Could not load players.");
        setPlayers(data.players ?? []);
        setError("");
      })
      .catch((loadError) => {
        setPlayers([]);
        setError(loadError instanceof Error ? loadError.message : "Could not load players.");
      })
      .finally(() => setLoading(false));
  }, []);

  function update<K extends keyof PlayerFilters>(key: K, value: PlayerFilters[K]) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl text-forest-dark">Players seeking sponsors</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Sorted by sponsor rating, using skill, tournament volume, social reach, and
        marketability. Filter by rating, division, hometown, and events.
      </p>

      <form className="mt-6 grid gap-3 rounded-2xl border border-line bg-card p-4 md:grid-cols-5">
        <label className="text-sm md:col-span-2">
          Search
          <input
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
            value={filters.query}
            onChange={(event) => update("query", event.target.value)}
            placeholder="Name, hometown, or bio"
          />
        </label>
        <label className="text-sm">
          Division
          <select
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
            value={filters.division}
            onChange={(event) => update("division", event.target.value)}
          >
            <option value="">All</option>
            {DIVISIONS.map((division) => (
              <option key={division} value={division}>
                {division}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Min rating
          <input
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
            type="number"
            value={filters.minRating}
            onChange={(event) => update("minRating", event.target.value)}
            placeholder="900"
          />
        </label>
        <label className="text-sm">
          Min events
          <input
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
            type="number"
            value={filters.minTournaments}
            onChange={(event) => update("minTournaments", event.target.value)}
            placeholder="10"
          />
        </label>
        <label className="text-sm md:col-span-2">
          Location
          <input
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
            value={filters.location}
            onChange={(event) => update("location", event.target.value)}
            placeholder="City, region, or state"
          />
        </label>
        <LocationFilters
          className="md:col-span-5"
          value={{ state: filters.state, region: filters.region ?? "", city: filters.city }}
          locations={locations}
          onChange={(location) => setFilters((current) => ({ ...current, ...location }))}
        />
      </form>

      {loading ? <DiscLoader message="Loading players…" /> : null}
      {error ? <p className="mt-6 text-sm text-[#ff8f8f]">{error}</p> : null}
      {loading ? null : (
        <>
          <p className="mt-6 text-sm text-muted">
            {results.length} {results.length === 1 ? "player" : "players"}
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {results.map((player) => (
              <PlayerCard key={player.slug} player={player} />
            ))}
          </div>
          {results.length === 0 && !error ? (
            <p className="mt-8 rounded-2xl border border-line bg-card p-6 text-muted">
              No players match those filters.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
