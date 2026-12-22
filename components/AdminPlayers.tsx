"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import PlayerCard from "@/components/PlayerCard";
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
  const [selected, setSelected] = useState<PlayerProfile | null>(null);
  const [socials, setSocials] = useState<SocialLinks>({ ...EMPTY_SOCIALS });
  const [message, setMessage] = useState("");
  const ranked = useMemo(
    () => sortPlayers(filterPlayers(players, { ...filters, query: "" }), sortBy),
    [players, filters, sortBy],
  );
  const ranks = useMemo(() => {
    const next = new Map<string, number>();
    ranked.forEach((player, index) => next.set(player.slug, index + 1));
    return next;
  }, [ranked]);
  const results = useMemo(
    () => (filters.query.trim() ? sortPlayers(filterPlayers(players, filters), sortBy) : ranked),
    [players, filters, sortBy, ranked],
  );
  const states = useMemo(
    () => [...new Set(players.map((player) => hometownParts(player.hometown).state).filter(Boolean))].sort(),
    [players],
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
    const response = await fetch(`/api/admin/players?adminPdga=${encodeURIComponent(adminPdga)}`);
    const data = (await response.json()) as { players?: PlayerProfile[]; enrich?: EnrichStatus; error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not load admin players.");
    setPlayers(data.players ?? []);
    setEnrich(data.enrich ?? {});
  }

  useEffect(() => {
    if (!isAdminPdga(adminPdga)) return;
    void loadPlayers().catch((error) => setMessage(error instanceof Error ? error.message : "Could not load players."));
    void fetch("/api/admin/players", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminPdga }),
    }).catch(() => undefined);
  }, [adminPdga]);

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
      <p className="mt-2 max-w-2xl text-muted">
        All backlog players are listed here. Players without a created profile stay hidden from the public site.
      </p>
      <p className="mt-3 text-sm text-muted">
        {enrich.running
          ? `Updating backlog: ${enrich.done ?? 0}/${enrich.total ?? 0}${enrich.current ? ` · ${enrich.current}` : ""}`
          : enrich.message || "Backlog is idle."}
      </p>
      {message ? <p className="mt-2 text-sm text-neon">{message}</p> : null}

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
        {results.length} {results.length === 1 ? "player" : "players"}
      </p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {results.map((player) => (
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
