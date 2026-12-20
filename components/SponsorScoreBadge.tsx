import { sponsorScore } from "@/lib/sponsorScore";
import type { PlayerProfile } from "@/lib/types";

export default function SponsorScoreBadge({
  player,
  size = "md",
}: {
  player: PlayerProfile;
  size?: "sm" | "md" | "lg";
}) {
  const score = sponsorScore(player);
  const valueClass =
    size === "lg" ? "text-4xl" : size === "sm" ? "text-2xl" : "text-3xl";

  return (
    <div className="text-right">
      <p className={`font-sport font-bold text-neon ${valueClass}`}>{score.total}</p>
      <p className="font-sport text-xs font-bold uppercase tracking-[0.14em] text-gold">
        Sponsor · {score.label}
      </p>
    </div>
  );
}
