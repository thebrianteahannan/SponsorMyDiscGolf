"use client";

import { useState } from "react";
import SponsorScoreBadge from "@/components/SponsorScoreBadge";
import { sponsorScore, sponsorScoreNotes, sponsorScoreTips } from "@/lib/sponsorScore";
import type { PlayerProfile } from "@/lib/types";

type ScoreKey = "skill" | "activity" | "reach" | "marketability";

const CATEGORIES: Array<{ key: ScoreKey; label: string; max: number }> = [
  { key: "skill", label: "Skill", max: 30 },
  { key: "activity", label: "Activity", max: 25 },
  { key: "reach", label: "Reach", max: 30 },
  { key: "marketability", label: "Marketability", max: 15 },
];

export default function SponsorRatingCard({
  player,
  socialHint = false,
}: {
  player: PlayerProfile;
  socialHint?: boolean;
}) {
  const score = sponsorScore(player);
  const notes = sponsorScoreNotes(player);
  const tips = sponsorScoreTips(player);
  const [open, setOpen] = useState<ScoreKey | null>(null);

  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl text-forest-dark">Sponsor rating</h2>
          <p className="mt-3 text-sm text-muted">
            Built from skill, tournament activity, social reach, and marketability. Click a category for ways to
            raise it.
          </p>
        </div>
        <SponsorScoreBadge player={player} size="lg" />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {CATEGORIES.map((category) => (
          <ScoreBar
            key={category.key}
            label={category.label}
            value={score[category.key]}
            max={category.max}
            note={notes[category.key]}
            tips={tips[category.key]}
            open={open === category.key}
            onToggle={() => setOpen((current) => (current === category.key ? null : category.key))}
          />
        ))}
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
  tips,
  open,
  onToggle,
}: {
  label: string;
  value: number;
  max: number;
  note: string;
  tips: string[];
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      className="rounded-xl bg-inset px-4 py-3 text-left"
      onClick={onToggle}
    >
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
      <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-forest">
        {open ? "Hide tips" : "How to improve"}
      </p>
      {open ? (
        <ul className="mt-2 space-y-1 text-xs text-charcoal/85">
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      ) : null}
    </button>
  );
}
