import Link from "next/link";
import PlayerAvatar from "@/components/PlayerAvatar";
import SponsorScoreBadge from "@/components/SponsorScoreBadge";
import { formatFollowers } from "@/lib/format";
import { totalFollowers } from "@/lib/sponsorScore";
import type { PlayerProfile } from "@/lib/types";

export default function PlayerCard({ player, rank }: { player: PlayerProfile; rank?: number }) {
  return (
    <Link
      href={`/players/${player.slug}`}
      className="block rounded-2xl border border-line bg-card p-5 transition hover:-translate-y-0.5 hover:border-neon"
    >
      <div className="flex items-start gap-4">
        <PlayerAvatar name={player.name} photoUrl={player.photoUrl} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div>
              {rank ? (
                <p className="font-sport text-xs font-bold uppercase tracking-[0.14em] text-gold">#{rank}</p>
              ) : null}
              <h3 className="font-display text-xl text-ink">{player.name}</h3>
              <p className="text-sm text-muted">{player.hometown}</p>
              {player.hasProfile === false ? (
                <p className="mt-1 font-sport text-[10px] font-bold uppercase tracking-[0.14em] text-gold">
                  No profile created
                </p>
              ) : null}
            </div>
            <div className="text-right">
              <SponsorScoreBadge player={player} />
              <p className="mt-1 font-sport text-xs font-bold uppercase tracking-[0.14em] text-muted">
                {player.rating} · {player.division}
              </p>
            </div>
          </div>
          <p className="mt-3 line-clamp-2 text-sm text-ink/80">{player.bio}</p>
          <p className="mt-3 text-sm text-muted">
            {player.tournamentsPlayedThisYear} tournaments this year
            {player.upcomingTournaments[0]
              ? ` · Next: ${player.upcomingTournaments[0].name}`
              : ""}
          </p>
          <p className="mt-1 text-sm text-muted">
            {formatFollowers(totalFollowers(player))} followers
          </p>
        </div>
      </div>
    </Link>
  );
}
