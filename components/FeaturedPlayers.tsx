"use client";

import PlayerCard from "@/components/PlayerCard";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { getFeaturedPlayers } from "@/lib/storage";

export default function FeaturedPlayers() {
  useBrowserStorage();
  const players = getFeaturedPlayers();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl text-forest-dark">Featured players</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Up-and-coming disc golfers with momentum, a public story, and room for a
        sponsor to help them take the next step.
      </p>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {players.map((player) => (
          <PlayerCard key={player.slug} player={player} />
        ))}
      </div>
      {players.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-line bg-card p-6 text-muted">
          No featured players yet.
        </p>
      ) : null}
    </div>
  );
}
