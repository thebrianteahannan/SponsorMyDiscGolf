import SponsorScoreBadge from "@/components/SponsorScoreBadge";
import { sponsorScore, sponsorScoreNotes } from "@/lib/sponsorScore";
import type { PlayerProfile } from "@/lib/types";

export default function SponsorRatingCard({
  player,
  socialHint = false,
}: {
  player: PlayerProfile;
  socialHint?: boolean;
}) {
  const score = sponsorScore(player);
  const notes = sponsorScoreNotes(player);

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
        <ScoreBar label="Skill" value={score.skill} max={30} note={notes.skill} />
        <ScoreBar label="Activity" value={score.activity} max={25} note={notes.activity} />
        <ScoreBar label="Reach" value={score.reach} max={30} note={notes.reach} />
        <ScoreBar label="Marketability" value={score.marketability} max={15} note={notes.marketability} />
      </div>
      {socialHint ? (
        <p className="mt-4 rounded-xl border border-neon bg-inset px-4 py-3 text-sm font-semibold text-neon">
          Entering your social accounts may boost your sponsor rating.
        </p>
      ) : null}
    </section>
  );
}

function ScoreBar({
  label,
  value,
  max,
  note,
}: {
  label: string;
  value: number;
  max: number;
  note: string;
}) {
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
      <p className="mt-2 text-xs text-muted">{note}</p>
    </div>
  );
}
