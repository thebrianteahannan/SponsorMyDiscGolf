"use client";

import { useEffect, useState } from "react";
import { formatDate } from "@/lib/format";
import { getAccessToken } from "@/lib/storage";
import type { CareerStats as Stats, PlayerProfile } from "@/lib/types";

const TIER_LABELS: Record<string, string> = {
  M: "Major",
  XM: "X-tier Major",
  ES: "Elite Series",
  NT: "National Tour",
  A: "A-tier",
  B: "B-tier",
  C: "C-tier",
  L: "League",
  XA: "X-tier A",
  XB: "X-tier B",
  XC: "X-tier C",
  XL: "X-tier League",
  U: "Unsanctioned",
};
const ORDER = ["M", "ES", "NT", "A", "B", "C", "L", "XM", "XA", "XB", "XC", "XL", "U"];

function ordinal(place: number) {
  const lastTwo = place % 100;
  const suffix = lastTwo >= 11 && lastTwo <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[place % 10] ?? "th";
  return `${place}${suffix}`;
}

function details(...parts: Array<string | undefined>) {
  return parts.filter(Boolean).join(" · ");
}

export default function CareerStats({ profile }: { profile: PlayerProfile }) {
  const number = profile.pdgaNumber?.replace(/\D/g, "") ?? "";
  const initial = profile.careerStats?.pdgaNumber === number ? profile.careerStats : undefined;
  const [loaded, setLoaded] = useState<{ number: string; stats?: Stats; status: string } | null>(null);

  useEffect(() => {
    if (!number) return;
    let cancelled = false;
    let timer: number | undefined;
    const controller = new AbortController();
    let attempts = 0;

    async function load() {
      try {
        const token = getAccessToken();
        const response = await fetch(`/api/career-stats?pdgaNumber=${encodeURIComponent(number)}`, {
          signal: controller.signal,
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          cache: "no-store",
        });
        const data = (await response.json()) as { status?: string; careerStats?: Stats };
        if (cancelled) return;
        if (response.ok && data.status === "done" && data.careerStats) {
          setLoaded({ number, stats: data.careerStats, status: "done" });
        } else if (response.ok && data.status === "loading" && attempts < 150) {
          attempts += 1;
          setLoaded({ number, status: "loading" });
          timer = window.setTimeout(() => void load(), 2000);
        } else {
          setLoaded({ number, status: "error" });
        }
      } catch {
        if (!cancelled) setLoaded({ number, status: "error" });
      }
    }

    void load();
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [number]);

  if (!number) return null;
  const current = loaded?.number === number ? loaded : null;
  const fetched = current?.stats;
  const stats = fetched && (!initial || fetched.updatedAt >= initial.updatedAt) ? fetched : initial;
  const finishes = new Map((stats?.bestFinishes ?? []).map((finish) => [finish.tier, finish]));
  const tiers = [...new Set(["M", "A", "B", "C", ...finishes.keys()])].sort((a, b) => {
    const ai = ORDER.indexOf(a);
    const bi = ORDER.indexOf(b);
    return (ai < 0 ? ORDER.length : ai) - (bi < 0 ? ORDER.length : bi) || a.localeCompare(b);
  });
  const highest = stats?.highestRound;

  return (
    <div className="mt-5 border-t border-line pt-5">
      <h2 className="font-display text-xl text-forest-dark">Career statistics</h2>
      {!stats || stats.thousandRatedRounds === undefined ? (
        <p className="mt-2 text-sm text-muted" role="status">
          {current?.status === "error"
            ? "Career statistics are currently unavailable."
            : "Loading career statistics from PDGA…"}
        </p>
      ) : null}
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-sm text-muted">Highest rated round</p>
          <p className="mt-1 font-semibold">{highest?.rating ?? "—"}</p>
          {highest ? (
            <p className="mt-1 break-words text-sm text-muted">
              {details(highest.name, highest.round ? `Round ${highest.round}` : "", highest.date ? formatDate(highest.date) : "")}
            </p>
          ) : null}
        </div>
        <div>
          <p className="text-sm text-muted">1000+ rated rounds</p>
          <p className="mt-1 font-semibold">{stats?.thousandRatedRounds ?? "—"}</p>
        </div>
      </div>
      {stats ? (
        <>
          <h3 className="mt-5 text-sm font-semibold text-forest-dark">Best finish by tier</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {tiers.map((tier) => {
              const finish = finishes.get(tier);
              return (
                <div key={tier} className="min-w-0 rounded-xl bg-inset px-3 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm text-muted">{TIER_LABELS[tier] ?? tier}</p>
                    <p className="font-semibold">{finish ? ordinal(finish.place) : "—"}</p>
                  </div>
                  {finish ? (
                    <p className="mt-1 break-words text-sm text-muted">
                      {details(finish.name, finish.division, finish.date.slice(0, 4))}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
