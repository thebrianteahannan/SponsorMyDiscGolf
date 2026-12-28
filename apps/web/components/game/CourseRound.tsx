"use client";

import { useContext, useState } from "react";
import { formatRelative, holeLength, type GameCourse, type Hole } from "@/lib/game/holes";
import { ROUND_LENGTHS, holeNumber, roundLengthsFor, roundTotals, type CourseRound, type RoundLength } from "@/lib/game/rounds";
import { formatDistance, useDistanceUnit } from "@/lib/game/units";
import { carryFullscreen } from "./FullscreenGame";

export function RoundChooser({ course, onRound, onHole }: {
  course: GameCourse;
  onRound: (course: GameCourse, length: RoundLength) => void;
  onHole: (hole: Hole) => void;
}) {
  const unit = useDistanceUnit();
  const available = roundLengthsFor(course);
  return (
    <section data-round-chooser="" className="rounded-xl border border-line bg-card p-4">
      <h2 className="font-display text-2xl">{course.name}</h2>
      <p className="mt-1 text-sm text-muted">Play a complete round or practice a single hole.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {ROUND_LENGTHS.map((n) => (
          <button key={n} type="button" disabled={!available.includes(n)} onClick={() => onRound(course, n)}
            className="rounded-full border border-neon px-4 py-2 text-sm font-semibold text-neon enabled:hover:bg-neon enabled:hover:text-desk disabled:border-line disabled:text-muted disabled:opacity-60">
            {n}-hole round{available.includes(n) ? "" : " · coming soon"}
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {course.holes.map((h, i) => (
          <button key={h.id} type="button" onClick={() => onHole(h)} className="rounded-lg border border-line bg-inset p-3 text-left hover:border-neon">
            <span className="block text-xs uppercase tracking-wider text-muted">Hole {i + 1}</span>
            <span className="block font-semibold">{h.name}</span>
            <span className="block text-sm text-muted">{formatDistance(holeLength(h), unit)} · Par {h.par}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

import { CourseRoundContext } from "./roundContext";
import { cardScores, useRoundCard } from "./MultiplayerCard";

export function useHoleNumber(hole: Hole) {
  const ctx = useContext(CourseRoundContext);
  return ctx ? `${ctx.round.index + 1}/${ctx.round.holes.length}` : holeNumber(hole);
}

function Scorecard({ round, current }: { round: CourseRound; current?: number }) {
  const { scores, strokes, relative } = roundTotals(round, current);
  const card = useRoundCard();
  const me = card?.players.find((p) => p.self);
  const totalPar = round.holes.reduce((sum, h) => sum + h.par, 0);
  const cell = "px-1.5 py-1 text-center";
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm tabular-nums">
        <thead>
          <tr className="text-muted">
            <th className={`${cell} text-left font-normal`}>Hole</th>
            {round.holes.map((h, i) => <th key={h.id} className={`${cell} font-semibold ${i === round.index ? "text-neon" : ""}`}>{i + 1}</th>)}
            <th className={`${cell} font-semibold`}>Total</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-t border-line text-muted">
            <th className={`${cell} text-left font-normal`}>Par</th>
            {round.holes.map((h) => <td key={h.id} className={cell}>{h.par}</td>)}
            <td className={cell}>{totalPar}</td>
          </tr>
          <tr className="border-t border-line">
            <th className={`${cell} text-left font-normal text-muted`}>{me ? me.name : "Score"}</th>
            {round.holes.map((h, i) => {
              const s = scores[i];
              const tone = s === undefined ? "text-muted" : s < h.par ? "text-neon" : s > h.par ? "text-[#ff8f8f]" : "";
              return <td key={h.id} className={`${cell} font-semibold ${tone}`}>{s ?? "–"}</td>;
            })}
            <td className={`${cell} font-semibold`}>{scores.length ? `${strokes} (${formatRelative(relative)})` : "–"}</td>
          </tr>
          {card?.players.filter((p) => !p.self).map((p) => {
            const theirs = cardScores(card, p);
            const sum = theirs.reduce((a, b) => a + b, 0);
            const par = theirs.reduce((a, _, i) => a + (round.holes[i]?.par ?? 0), 0);
            return (
              <tr key={p.id} className="border-t border-line">
                <th className={`${cell} max-w-24 truncate text-left font-normal`} style={{ color: p.color }}>{p.name}</th>
                {round.holes.map((h, i) => {
                  const s = theirs[i];
                  const tone = s === undefined ? "text-muted" : s < h.par ? "text-neon" : s > h.par ? "text-[#ff8f8f]" : "";
                  return <td key={h.id} className={`${cell} font-semibold ${tone}`}>{s ?? "–"}</td>;
                })}
                <td className={`${cell} font-semibold`}>{theirs.length ? `${sum} (${formatRelative(sum - par)})` : "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function RoundCard({ finished, strokes }: { finished: boolean; strokes: number }) {
  const ctx = useContext(CourseRoundContext);
  if (!ctx) return null;
  return (
    <div className="mt-4">
      <h3 className="mb-2 font-display text-lg">{ctx.round.course.name} · {ctx.round.holes.length} holes</h3>
      <Scorecard round={ctx.round} current={finished ? strokes : undefined} />
    </div>
  );
}

export function RoundActions({ strokes, replay }: { strokes: number; replay: () => void }) {
  const ctx = useContext(CourseRoundContext);
  const [summary, setSummary] = useState(false);
  const card = useRoundCard();
  const primary = "rounded-full bg-neon px-5 py-2 font-semibold text-desk";
  if (!ctx) return <button type="button" onClick={replay} className={primary}>Play again</button>;
  const { round } = ctx;
  const last = round.index === round.holes.length - 1;
  const totals = roundTotals(round, strokes);
  const waiting = card?.players.filter((p) => !p.self && cardScores(card, p).length <= round.index) ?? [];
  return (
    <>
      {summary ? (
        <div data-round-summary="" className="w-full rounded-lg border border-line bg-inset p-3 text-left">
          <p className="mb-2 text-center font-display text-2xl text-neon">Round complete · {totals.strokes} ({formatRelative(totals.relative)})</p>
          <Scorecard round={round} current={strokes} />
        </div>
      ) : (
        <p className="w-full text-sm text-muted">Round: {totals.strokes} ({formatRelative(totals.relative)}) through {round.index + 1} of {round.holes.length}</p>
      )}
      {waiting.length ? (
        <p data-card-waiting="" className="w-full text-sm font-semibold">Waiting for {waiting.map((p) => p.name).join(", ")} to finish the hole…</p>
      ) : summary && card && !card.host ? (
        <p className="w-full text-sm text-muted">The host can start another round.</p>
      ) : summary ? (
        <button type="button" onClick={(e) => { carryFullscreen(e.currentTarget); ctx.restart(); }} className={primary}>Play another round</button>
      ) : last ? (
        <button type="button" onClick={() => setSummary(true)} className={primary}>Finish round</button>
      ) : (
        <button type="button" onClick={(e) => { carryFullscreen(e.currentTarget); ctx.next(strokes); }} className={primary}>Next hole</button>
      )}
      {summary || card ? null : <button type="button" onClick={replay} className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:border-neon">Replay hole</button>}
    </>
  );
}
