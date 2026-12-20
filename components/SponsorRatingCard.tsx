import SponsorScoreBadge from "@/components/SponsorScoreBadge";
import { sponsorScore } from "@/lib/sponsorScore";
import type { PlayerProfile } from "@/lib/types";

export default function SponsorRatingCard({ player }: { player: PlayerProfile }) {
  const score = sponsorScore(player);

  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl text-forest-dark">Sponsor rating</h2>
          <p className="mt-3 text-sm text-muted">
            Built from skill, tournament activity, social reach, and marketability.
          </p>
        </div>
        <SponsorScoreBadge player={player} size="lg" />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <ScoreBar label="Skill" value={score.skill} max={30} />
        <ScoreBar label="Activity" value={score.activity} max={25} />
        <ScoreBar label="Reach" value={score.reach} max={30} />
        <ScoreBar label="Marketability" value={score.marketability} max={15} />
      </div>
    </section>
  );
}

function ScoreBar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="rounded-xl bg-inset px-4 py-3">
      <div className="flex items-center justify-between text-sm">
        <p>{label}</p>
        <p className="font-sport font-bold text-neon">
          {value}/{max}
        </p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-card">
        <div className="h-full rounded-full bg-neon" style={{ width: `${Math.round((value / max) * 100)}%` }} />
      </div>
    </div>
  );
}
