"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import DiscLoader from "@/components/DiscLoader";
import PlayerCard from "@/components/PlayerCard";
import UsCoverageMap, { type StateCoverage } from "@/components/UsCoverageMap";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { isAdminPdga } from "@/lib/admin";
import { filterPlayers, getCurrentUser, hometownParts, refreshCurrentUser } from "@/lib/storage";
import { sponsorScore, totalFollowers } from "@/lib/sponsorScore";
import { EMPTY_FILTERS, EMPTY_SOCIALS, type PlayerFilters, type PlayerProfile, type SocialLinks } from "@/lib/types";

type PlayerSort = "ranking" | "rating" | "followers";

function sortPlayers(players: PlayerProfile[], sortBy: PlayerSort) {
  if (sortBy === "rating") {
    return [...players].sort((a, b) => b.rating - a.rating || sponsorScore(b).total - sponsorScore(a).total);
  }
  if (sortBy === "followers") {
    return [...players].sort(
      (a, b) => totalFollowers(b) - totalFollowers(a) || sponsorScore(b).total - sponsorScore(a).total,
    );
  }
  return players;
}

type EnrichStatus = {
  running?: boolean;
  current?: string;
  done?: number;
  total?: number;
  message?: string;
  state?: string;
};

export default function AdminPlayers() {
  useBrowserStorage();
  const [user, setUser] = useState(() => getCurrentUser());
  const adminPdga = user?.profile.pdgaNumber ?? "";

  useEffect(() => {
    void refreshCurrentUser().then(setUser);
  }, []);
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [filters, setFilters] = useState<PlayerFilters>(EMPTY_FILTERS);
  const [sortBy, setSortBy] = useState<PlayerSort>("ranking");
  const [enrich, setEnrich] = useState<EnrichStatus>({});
  const [coverage, setCoverage] = useState<StateCoverage[]>([]);
  const [playerCount, setPlayerCount] = useState(0);
  const [selected, setSelected] = useState<PlayerProfile | null>(null);
  const [socials, setSocials] = useState<SocialLinks>({ ...EMPTY_SOCIALS });
  const [message, setMessage] = useState("");
  const [searching, setSearching] = useState(false);
  const [loadingCoverage, setLoadingCoverage] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchRanks, setSearchRanks] = useState<Record<string, number>>({});
  const loadId = useRef(0);
  const ranked = useMemo(
    () => sortPlayers(filterPlayers(players, { ...filters, query: "" }), sortBy),
    [players, filters, sortBy],
  );
  const ranks = useMemo(() => {
    if (!filters.state && filters.query.trim()) {
      return new Map(Object.entries(searchRanks));
    }
    const next = new Map<string, number>();
    ranked.forEach((player, index) => next.set(player.slug, index + 1));
    return next;
  }, [ranked, filters.state, filters.query, searchRanks]);
  const results = useMemo(
    () => (filters.query.trim() ? sortPlayers(filterPlayers(players, filters), sortBy) : ranked),
    [players, filters, sortBy, ranked],
  );
  const states = useMemo(
    () => coverage.filter((state) => state.loaded).map((state) => state.abbr).sort(),
    [coverage],
  );
  const cities = useMemo(() => {
    const matching = filters.state
      ? players.filter((player) => hometownParts(player.hometown).state === filters.state)
      : players;
    return [...new Set(matching.map((player) => hometownParts(player.hometown).city).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b),
    );
  }, [players, filters.state]);

  async function loadPlayers() {
    const id = ++loadId.current;
    const params = new URLSearchParams({ adminPdga });
    if (filters.state) params.set("state", filters.state);
    else if (searchQuery.trim()) {
      params.set("q", searchQuery.trim());
      params.set("sort", sortBy);
      if (filters.city) params.set("city", filters.city);
      if (filters.division) params.set("division", filters.division);
      if (filters.minTournaments) params.set("minTournaments", filters.minTournaments);
    }
    setSearching(Boolean(filters.state || searchQuery.trim()));
    if (filters.state || searchQuery.trim()) setPlayers([]);
    const response = await fetch(`/api/admin/players?${params.toString()}`);
    const data = (await response.json()) as {
      players?: PlayerProfile[];
      ranks?: Record<string, number>;
      playerCount?: number;
      enrich?: EnrichStatus;
      coverage?: StateCoverage[];
      error?: string;
    };
    if (data.coverage) setCoverage(data.coverage);
    if (data.playerCount !== undefined) setPlayerCount(data.playerCount);
    if (data.coverage) setLoadingCoverage(false);
    if (id !== loadId.current) return;
    if (!response.ok) throw new Error(data.error ?? "Could not load admin players.");
    setPlayers(data.players ?? []);
    setSearchRanks(data.ranks ?? {});
    setEnrich(data.enrich ?? {});
    setSearching(false);
    setLoadingCoverage(false);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setSearchQuery(filters.query), 250);
    return () => window.clearTimeout(timer);
  }, [filters.query]);

  useEffect(() => {
    if (!isAdminPdga(adminPdga)) return;
    void loadPlayers().catch((error) => {
      setSearching(false);
      setLoadingCoverage(false);
      setMessage(error instanceof Error ? error.message : "Could not load players.");
    });
  }, [adminPdga, filters.state, filters.state ? "" : searchQuery, filters.state ? "" : sortBy, filters.state ? "" : filters.city, filters.state ? "" : filters.division, filters.state ? "" : filters.minTournaments]);

  useEffect(() => {
    if (!enrich.running) return;
    const timer = window.setInterval(() => {
      void loadPlayers().catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [enrich.running, adminPdga]);

  if (!isAdminPdga(adminPdga)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="font-display text-3xl text-forest-dark">Admin only</h1>
        <p className="mt-2 text-muted">Log in with the admin PDGA number to manage the player backlog.</p>
      </div>
    );
  }

  async function refreshPlayer(player: PlayerProfile) {
    setMessage(`Updating ${player.name}…`);
    const response = await fetch("/api/admin/players", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminPdga, pdgaNumber: player.pdgaNumber }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setMessage(data.error ?? "Could not update that player.");
      return;
    }
    await loadPlayers();
    setMessage(`Updated ${player.name}.`);
  }

  async function saveSocials() {
    if (!selected) return;
    const response = await fetch("/api/admin/socials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminPdga, pdgaNumber: selected.pdgaNumber, socials }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setMessage(data.error ?? "Could not save socials.");
      return;
    }
    await loadPlayers();
    setMessage(`Saved socials for ${selected.name}.`);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl text-forest-dark">Admin players</h1>
      <p className="mt-3 text-sm">
        <Link href="/admin/socials" className="text-forest hover:text-neon">
          Find popular social golfers
        </Link>
      </p>
      <p className="mt-3 text-sm text-muted">
        {enrich.running
          ? `Updating backlog: ${enrich.done ?? 0}/${enrich.total ?? 0}${enrich.current ? ` · ${enrich.current}` : ""}${enrich.message ? ` · ${enrich.message}` : ""}`
          : enrich.message || "Backlog is idle."}
      </p>
      <p className="mt-2 text-sm text-muted">
        {playerCount.toLocaleString()} players loaded. Click a state to see its players.
      </p>
      {message ? <p className="mt-2 text-sm text-neon">{message}</p> : null}
      <button
        type="button"
        className="mt-3 rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest disabled:cursor-not-allowed disabled:opacity-40"
        disabled={Boolean(enrich.running)}
        onClick={() => {
          void fetch("/api/admin/players", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ adminPdga, quickLoad: true }),
          })
            .then(() => loadPlayers())
            .catch(() => setMessage("Could not start the 2026 quick load."));
        }}
      >
        Quick load 2026 players
      </button>

      <UsCoverageMap
        coverage={coverage}
        selected={filters.state}
        onSelect={(state) => setFilters((current) => ({ ...current, state, city: "" }))}
        playerCount={playerCount}
        loading={loadingCoverage}
        updating={Boolean(enrich.running)}
        updateDone={enrich.done ?? 0}
        updateTotal={enrich.total ?? 0}
        updatePlayer={enrich.current ?? ""}
        updateState={enrich.state ?? ""}
      />
      {filters.state ? (
        <div className="mt-3 rounded-2xl border border-line bg-card p-4 text-sm">
          {(() => {
            const stats = coverage.find((state) => state.abbr === filters.state);
            if (!stats) return <p className="text-muted">No coverage numbers for {filters.state} yet.</p>;
            return (
              <>
                <p className="font-semibold text-forest-dark">{stats.name}</p>
                <p className="mt-1 text-muted">
                  Loaded {stats.loaded} of {stats.members} PDGA members from the 2025 year-end report.
                </p>
                <p className="mt-1 text-muted">
                  PDGA history: {stats.pdgaReady} of {stats.loaded}. Social search: {stats.socialReady} of {stats.loaded}.
                </p>
                <button
                  type="button"
                  className="mt-3 rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={Boolean(enrich.running) || stats.loaded === 0}
                  onClick={() => {
                    void fetch("/api/admin/players", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ adminPdga, state: stats.abbr }),
                    })
                      .then(() => loadPlayers())
                      .catch(() => setMessage(`Could not start ${stats.name}.`));
                  }}
                >
                  {enrich.running
                    ? "Update already running"
                    : stats.loaded
                      ? `Update ${stats.name}`
                      : `No ${stats.name} players loaded yet`}
                </button>
              </>
            );
          })()}
        </div>
      ) : null}

      <label className="mt-6 block text-sm">
        Search
        <input
          className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
          value={filters.query}
          onChange={(event) => setFilters((current) => ({ ...current, query: event.target.value }))}
          placeholder="Name, hometown, PDGA number, or bio"
        />
      </label>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={filters.minTournaments === "1"}
          onChange={(event) =>
            setFilters((current) => ({ ...current, minTournaments: event.target.checked ? "1" : "" }))
          }
        />
        Played a tournament this year
      </label>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          State
          <select
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
            value={filters.state}
            onChange={(event) =>
              setFilters((current) => ({ ...current, state: event.target.value, city: "" }))
            }
          >
            <option value="">All states</option>
            {states.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          City
          <select
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
            value={filters.city}
            onChange={(event) => setFilters((current) => ({ ...current, city: event.target.value }))}
          >
            <option value="">All cities</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {(["MPO", "MA1", "FPO", "FA1"] as const).map((division) => {
          const selectedDivision = filters.division === division;
          return (
            <button
              key={division}
              type="button"
              aria-pressed={selectedDivision}
              className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                selectedDivision ? "border-neon text-neon" : "border-line text-muted"
              }`}
              onClick={() =>
                setFilters((current) => ({
                  ...current,
                  division: current.division === division ? "" : division,
                }))
              }
            >
              {division}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {(
          [
            ["ranking", "Sort by ranking"],
            ["rating", "Sort by rating"],
            ["followers", "Sort by followers"],
          ] as const
        ).map(([value, label]) => {
          const selectedSort = sortBy === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={selectedSort}
              className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                selectedSort ? "border-neon text-neon" : "border-line text-muted"
              }`}
              onClick={() => setSortBy(value)}
            >
              {label}
            </button>
          );
        })}
      </div>

      {selected ? (
        <section className="mt-6 rounded-2xl border border-line bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl text-forest-dark">{selected.name}</h2>
              <p className="text-sm text-muted">
                PDGA #{selected.pdgaNumber}
                {selected.hasProfile ? "" : " · No profile created"}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                className="rounded-full border border-line px-4 py-2 text-sm font-semibold"
                onClick={() => void refreshPlayer(selected)}
              >
                Request updated information
              </button>
              <Link href={`/players/${selected.slug}`} className="rounded-full border border-line px-4 py-2 text-sm font-semibold">
                View player
              </Link>
            </div>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {(Object.keys(EMPTY_SOCIALS) as Array<keyof SocialLinks>).map((network) => (
              <label key={network} className="text-sm capitalize">
                {network}
                <input
                  className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
                  value={socials[network]}
                  onChange={(event) => setSocials((current) => ({ ...current, [network]: event.target.value }))}
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            className="mt-4 rounded-full bg-neon px-4 py-2 text-sm font-semibold text-desk"
            onClick={() => void saveSocials()}
          >
            Save socials
          </button>
        </section>
      ) : null}

      <p className="mt-6 text-sm text-muted">
        {searching
          ? "Searching…"
          : filters.state || filters.query.trim()
            ? `${results.length} ${results.length === 1 ? "player" : "players"}`
            : "Select a state on the map to list its players."}
        {results.length > 80 ? " · showing the first 80. Search to narrow the list." : ""}
      </p>
      {searching ? (
        <DiscLoader message={filters.state ? `Loading ${filters.state} players…` : "Searching players…"} />
      ) : null}
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {searching ? null : results.slice(0, 80).map((player) => (
          <div key={player.slug} className="space-y-2">
            <PlayerCard player={player} rank={ranks.get(player.slug)} />
            <button
              type="button"
              className="rounded-full border border-line px-3 py-1 text-xs font-semibold"
              onClick={() => {
                setSelected(player);
                setSocials({ ...EMPTY_SOCIALS, ...(player.socials ?? {}) });
              }}
            >
              Edit player
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
