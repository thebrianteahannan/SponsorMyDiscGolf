"use client";

import { useEffect, useState } from "react";
import { hasWorldsData } from "@/lib/worldsQualify";
import { worldsOutlook } from "@/lib/worldsOutlook";
import { getAccessToken } from "@/lib/storage";
import type { PlayerProfile } from "@/lib/types";

type Props = {
  player: PlayerProfile;
  onInterestChange?: (checked: boolean) => void;
};

export default function WorldsQualificationCard({ player, onInterestChange }: Props) {
  const number = player.pdgaNumber?.replace(/\D/g, "") ?? "";
  const needsPoints = Boolean(number && number !== "0" && !hasWorldsData(player));
  const [loaded, setLoaded] = useState<{
    number: string;
    data?: Partial<PlayerProfile>;
    error?: boolean;
  } | null>(null);
  const [estimated, setEstimated] = useState<{
    number: string;
    data: Partial<PlayerProfile>;
    partial: boolean;
  } | null>(null);

  useEffect(() => {
    if (!needsPoints) return;
    const controller = new AbortController();
    let timer: number | undefined;
    let attempts = 0;

    async function load() {
      try {
        const token = getAccessToken();
        const response = await fetch(`/api/worlds-points?pdgaNumber=${encodeURIComponent(number)}`, {
          signal: controller.signal,
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          cache: "no-store",
        });
        const result = (await response.json()) as { status?: string; data?: Partial<PlayerProfile> };
        if (controller.signal.aborted) return;
        if (response.ok && result.status === "done" && result.data) {
          setLoaded({ number, data: result.data });
        } else if (response.ok && result.status === "loading" && attempts < 150) {
          attempts += 1;
          timer = window.setTimeout(() => void load(), 2000);
        } else {
          setLoaded({ number, error: true });
        }
      } catch {
        if (!controller.signal.aborted) setLoaded({ number, error: true });
      }
    }

    void load();
    const token = getAccessToken();
    void fetch(`/api/worlds-points?pdgaNumber=${encodeURIComponent(number)}&estimate=1`, {
      signal: controller.signal,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) return;
        const result = (await response.json()) as {
          status?: string;
          data?: Partial<PlayerProfile> & { partial?: boolean };
        };
        if (!controller.signal.aborted && result.status === "estimated" && result.data) {
          const { partial, ...data } = result.data;
          setEstimated({ number, data, partial: Boolean(partial) });
        }
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [number, needsPoints]);

  const current = loaded?.number === number ? loaded : null;
  const estimate =
    needsPoints && !current?.data && estimated?.number === number ? estimated : null;
  const data = current?.data ?? estimate?.data;
  const updated = needsPoints && data ? { ...player, ...data } : player;
  return (
    <WorldsCard
      player={updated}
      onInterestChange={onInterestChange}
      estimateMessage={
        estimate
          ? `Calculated from ${new Date().getFullYear()} tournament finishes, tiers, and field sizes.${estimate.partial ? " Some tournaments could not be included." : ""}${current?.error ? "" : " These points will update when official PDGA points are loaded."}`
          : undefined
      }
      missingMessage={
        current?.error || !needsPoints
          ? "Worlds progress is currently unavailable because tournament points could not be loaded."
          : "Loading tournament points from PDGA…"
      }
    />
  );
}

function WorldsCard({
  player,
  onInterestChange,
  missingMessage,
  estimateMessage,
}: Props & { missingMessage: string; estimateMessage?: string }) {
  if (!player.pdgaNumber) return null;

  const loaded = hasWorldsData(player);
  const tracks = loaded ? worldsOutlook(player) : [];
  if (loaded && !tracks.length) return null;
  const years = Array.from(new Set(tracks.map((track) => track.worldsYear)));

  return (
    <>
    {onInterestChange ? (
      <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={Boolean(player.interestedInWorlds)}
          onChange={(event) => onInterestChange(event.target.checked)}
        />
        Are you interested in trying to qualify for Worlds?
      </label>
    ) : null}
    <details open={Boolean(player.interestedInWorlds)} className="group rounded-2xl border border-line bg-card p-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <h2 className="font-display text-2xl text-forest-dark">Worlds qualification</h2>
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180">
          <path d="m5 7.5 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      {!loaded ? (
        <p className="mt-3 text-sm text-muted">
          {missingMessage}
        </p>
      ) : (
      <>
      <p className="mt-2 text-sm text-muted">
        Unofficial estimate from PDGA points, rating, and events. Official invites come from the PDGA.
      </p>
      {estimateMessage ? <p className="mt-2 text-sm text-muted">{estimateMessage}</p> : null}
      {years.map((year) => (
      <div key={year} className="mt-4 space-y-4">
        <h3 className="font-display text-xl text-forest-dark">
          {year} Worlds{tracks.find((track) => track.worldsYear === year)?.projected ? " outlook" : ""}
        </h3>
        {tracks.filter((track) => track.worldsYear === year).map((track) => (
          <article key={track.id} className="rounded-xl bg-inset px-4 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-xl text-forest-dark">{track.title}</h3>
              <p className="text-xs font-semibold uppercase tracking-wide text-gold">
                {track.qualified
                  ? "On an invite path"
                  : track.outlook === "missed"
                    ? "Missed"
                    : track.outlook === "out-of-reach"
                      ? "Out of reach"
                      : track.outlook === "reasonable"
                        ? "Reasonable goal"
                        : track.outlook === "unlikely"
                          ? "Unlikely"
                          : track.seasonClosed
                            ? "Season closed"
                            : "Not yet qualified"}
              </p>
            </div>
            <p className="mt-2 text-sm text-ink/85">{track.summary}</p>
            {track.projected ? (
              <p className="mt-2 text-sm text-muted">
                Qualifying season: {track.qualifyingYear}
                {track.pointsNeeded ? ` · ${track.pointsNeeded} points needed` : ""}
                {track.id.startsWith("pro-") && track.ratingNeeded ? ` · ${track.ratingNeeded} rating points needed` : ""}
              </p>
            ) : (
            <p className="mt-2 text-sm text-muted">
              {track.eventsPlayed} of 3 events in {track.qualifyingYear}
              {track.points != null ? ` · ${track.points} points` : ""}
              {track.pointsNeeded ? ` · ${track.pointsNeeded} points still needed` : ""}
              {track.ratingNeeded ? ` · ${track.ratingNeeded} rating points still needed` : ""}
            </p>
            )}
            {track.ratingAdvice.length ? (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
                {track.ratingAdvice.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null}
            {track.recipes.length ? (
              <div className="mt-3">
                <p className="text-sm font-semibold text-forest-dark">Do any one of these</p>
                <p className="mt-1 text-sm text-muted">
                  Each option is enough on its own.
                </p>
                <ul className="mt-2 space-y-2 text-sm">
                  {track.recipes.map((recipe, index) => (
                    <li key={recipe.text}>
                      {index > 0 ? (
                        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gold">or</p>
                      ) : null}
                      <p className="rounded-lg border border-line bg-card px-3 py-2">{recipe.text}</p>
                    </li>
                  ))}
                </ul>
                {player.upcomingTournaments.some((event) => event.date.startsWith(`${track.qualifyingYear}-`)) ? (
                  <p className="mt-2 text-sm text-muted">
                    Upcoming events already on this profile can count toward that plan.
                  </p>
                ) : null}
                <p className="mt-2 text-xs text-muted">
                  Recipes are estimates. Actual points depend on field size, ties, and the division played.
                </p>
              </div>
            ) : null}
            {track.notes.length ? (
              <ul className="mt-3 space-y-1 text-xs text-muted">
                {track.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            ) : null}
          </article>
        ))}
      </div>
      ))}
      </>
      )}
    </details>
    </>
  );
}
