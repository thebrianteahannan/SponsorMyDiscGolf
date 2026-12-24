"use client";

import { hasWorldsData, worldsTracks } from "@/lib/worldsQualify";
import type { PlayerProfile } from "@/lib/types";

export default function WorldsQualificationCard({ player }: { player: PlayerProfile }) {
  if (!player.pdgaNumber) return null;

  if (!hasWorldsData(player)) {
    return (
      <section className="rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Worlds qualification</h2>
        <p className="mt-3 text-sm text-muted">
          Worlds progress appears after the next PDGA refresh, once tournament points are loaded.
        </p>
      </section>
    );
  }

  const tracks = worldsTracks(player);
  if (!tracks.length) return null;

  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-2xl text-forest-dark">Worlds qualification</h2>
      <p className="mt-2 text-sm text-muted">
        Unofficial estimate from PDGA points, rating, and events. Official invites come from the PDGA.
      </p>
      <div className="mt-4 space-y-4">
        {tracks.map((track) => (
          <article key={track.id} className="rounded-xl bg-inset px-4 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-xl text-forest-dark">{track.title}</h3>
              <p className="text-xs font-semibold uppercase tracking-wide text-gold">
                {track.qualified ? "On an invite path" : track.seasonClosed ? "Season closed" : "Not yet qualified"}
              </p>
            </div>
            <p className="mt-2 text-sm text-ink/85">{track.summary}</p>
            <p className="mt-2 text-sm text-muted">
              {track.eventsPlayed} of 3 events in {track.qualifyingYear}
              {track.points != null ? ` · ${track.points} points` : ""}
              {track.pointsNeeded ? ` · ${track.pointsNeeded} points still needed` : ""}
              {track.ratingNeeded ? ` · ${track.ratingNeeded} rating points still needed` : ""}
            </p>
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
                {player.upcomingTournaments.length ? (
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
    </section>
  );
}
