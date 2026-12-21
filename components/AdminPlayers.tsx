"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import PlayerCard from "@/components/PlayerCard";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { isAdminPdga } from "@/lib/admin";
import { filterPlayers, getCurrentUser, refreshCurrentUser } from "@/lib/storage";
import { EMPTY_FILTERS, EMPTY_SOCIALS, type PlayerFilters, type PlayerProfile, type SocialLinks } from "@/lib/types";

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
  const [enrich, setEnrich] = useState<EnrichStatus>({});
  const [selected, setSelected] = useState<PlayerProfile | null>(null);
  const [socials, setSocials] = useState<SocialLinks>({ ...EMPTY_SOCIALS });
  const [message, setMessage] = useState("");
  const results = useMemo(() => filterPlayers(players, filters), [players, filters]);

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
            <PlayerCard player={player} />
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
