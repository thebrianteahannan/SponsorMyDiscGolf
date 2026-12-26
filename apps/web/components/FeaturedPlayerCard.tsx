import LocationRegion from "@/components/LocationRegion";
import Link from "next/link";
import PlayerAvatar from "@/components/PlayerAvatar";
import PlayerCard from "@/components/PlayerCard";
import type { FeaturedPlayer } from "@/lib/featuredTypes";

export default function FeaturedPlayerCard({ player, rank }: { player: FeaturedPlayer; rank: number }) {
  const href = `/players/${encodeURIComponent(player.slug || `pdga-${player.pdgaNumber}`)}`;
  if (player.profile) {
    return (
      <PlayerCard player={player.profile} rank={rank}>
        {player.reasons.length ? (
          <ul className="mt-3 space-y-1 text-sm text-ink/80">
            {player.reasons.map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
        ) : null}
      </PlayerCard>
    );
  }
  const content = (
    <>
      <div className="flex items-center gap-4">
        <PlayerAvatar name={player.name} photoUrl={player.photoUrl} />
        <div className="min-w-0">
          <p className="font-sport text-xs font-bold uppercase tracking-[0.14em] text-gold">#{rank}</p>
          <h3 className="font-display text-xl text-ink">{player.name}</h3>
          <p className="text-sm text-muted"><LocationRegion location={player.hometown} /></p>
        </div>
      </div>
      <ul className="mt-4 space-y-1 text-sm text-ink/80">
        {player.reasons.map((reason) => <li key={reason}>{reason}</li>)}
      </ul>
      <p className="mt-3 text-sm text-muted">
        {player.rating || "Unrated"}{player.division ? ` · ${player.division}` : ""}
      </p>
    </>
  );
  const className = "block rounded-2xl border border-line bg-card p-5 transition hover:-translate-y-0.5 hover:border-neon";
  return <Link href={href} className={className}>{content}</Link>;
}
