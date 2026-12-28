"use client";

import { useContext, useEffect, useState, type FormEvent } from "react";
import type { Avatar } from "@/lib/game/avatar";
import { formatRelative, type GameCourse, type Point } from "@/lib/game/holes";
import { CARD_SIZE, canHostCard, cleanCode, playerScores, validCode } from "@/lib/game/multiplayer";
import type { ThrowSettings } from "@/lib/game/physics";
import { roundLengthsFor, type CourseRound, type RoundLength } from "@/lib/game/rounds";
import { getCurrentUser } from "@/lib/storage";
import { currentCard, hostCard, joinCard, leaveCard, reportCard, setCardReady, useCard, watchPlayer, type CardPlayer, type CardView } from "./cardSession";
import { CourseRoundContext } from "./roundContext";

const NAME = "smdg-game-card-name";

export function CardLobby({ course, avatar, invite, onEnter }: {
  course: GameCourse; avatar: Avatar | null; invite?: string; onEnter: (round: CourseRound) => void;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState(invite ?? "");
  const lengths = roundLengthsFor(course);
  const [length, setLength] = useState<RoundLength>(lengths[0] ?? 3);
  const [timed, setTimed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void Promise.resolve().then(() => {
      let saved = "";
      try { saved = localStorage.getItem(NAME) ?? ""; } catch { /* Use the profile name. */ }
      setName((n) => n || getCurrentUser()?.profile?.name?.slice(0, 24) || saved);
    });
  }, []);

  async function run(action: (name: string) => Promise<CourseRound>) {
    const who = name.trim();
    if (!who) { setError("Enter your name for the scorecard."); return; }
    setBusy(true); setError("");
    try {
      try { localStorage.setItem(NAME, who); } catch { /* Ignore unavailable storage. */ }
      const round = await action(who);
      onEnter({ ...round, match: currentCard()?.match ?? 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open the card.");
      setBusy(false);
    }
  }

  const join = (e: FormEvent) => { e.preventDefault(); void run((who) => joinCard(code, who, avatar)); };
  const input = "min-w-0 rounded-lg border border-line bg-inset px-3 py-2";
  return (
    <section data-card-lobby="" className="rounded-xl border border-line bg-card p-4">
      <h2 className="font-display text-2xl">Play with friends</h2>
      <p className="mt-1 text-sm text-muted">Set up a card for up to {CARD_SIZE} players and share the invite code, or join someone else&apos;s card.</p>
      <label className="mt-3 flex max-w-sm flex-col gap-1 text-sm">
        Your name
        <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Name on the scorecard" className={input} />
      </label>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {canHostCard(course) && lengths.length ? (
          <div className="rounded-lg border border-line p-3">
            <h3 className="font-semibold">Host a card</h3>
            <p className="mt-1 text-sm text-muted">{course.name}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {lengths.length > 1 ? (
                <select aria-label="Round length" value={length} onChange={(e) => setLength(Number(e.target.value) as RoundLength)} className={input}>
                  {lengths.map((n) => <option key={n} value={n}>{n} holes</option>)}
                </select>
              ) : null}
              <button type="button" disabled={busy} onClick={() => void run((who) => hostCard(course, length, who, avatar, timed))}
                className="rounded-full bg-neon px-4 py-2 text-sm font-semibold text-desk disabled:opacity-50">
                Create {length}-hole card
              </button>
            </div>
            <label className="mt-2 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!timed} onChange={(e) => setTimed(!e.target.checked)} />
              No throw timer
            </label>
          </div>
        ) : null}
        <form onSubmit={join} className="rounded-lg border border-line p-3">
          <h3 className="font-semibold">Join a card</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            <input aria-label="Invite code" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="Invite code"
              autoCapitalize="characters" autoComplete="off" className={`${input} w-36 uppercase tracking-widest`} />
            <button type="submit" disabled={busy || !validCode(code)} className="rounded-full border border-neon px-4 py-2 text-sm font-semibold text-neon disabled:opacity-50">Join</button>
          </div>
        </form>
      </div>
      {busy ? <p role="status" className="mt-3 text-sm text-muted">Connecting…</p> : null}
      {error ? <p role="alert" className="mt-3 text-sm text-[#ff8f8f]">{error}</p> : null}
    </section>
  );
}

export function useRoundCard() {
  const ctx = useContext(CourseRoundContext);
  const card = useCard();
  return ctx && card && ctx.round.match !== undefined ? card : null;
}

export function cardScores(card: CardView, p: CardPlayer) {
  return p.state && p.state.match === card.match ? playerScores(p.state) : [];
}

/** True while a card is still gathering players and nobody has thrown yet. */
export function cardWaiting(card: CardView | null) {
  if (!card) return false;
  const underway = card.players.some((p) => {
    const s = p.state;
    return Boolean(s && s.match === card.match && (s.index > 0 || s.strokes > 0 || s.finished || s.scores.length > 0));
  });
  return !underway && card.players.some((p) => p.ready !== card.match);
}

function total(card: CardView, p: CardPlayer) {
  const scores = cardScores(card, p);
  if (!scores.length) return "–";
  const strokes = scores.reduce((a, b) => a + b, 0);
  const par = scores.reduce((a, _, i) => a + (card.course.holes[i]?.par ?? 0), 0);
  return `${strokes} (${formatRelative(strokes - par)})`;
}

/** Shares this player's progress with the card and shows who else is playing. */
export function CardHud({ lie, strokes, finished, settings }: { lie: Point; strokes: number; finished: boolean; settings: ThrowSettings }) {
  const ctx = useContext(CourseRoundContext);
  const card = useRoundCard();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const round = ctx?.round;
  const match = round?.match;
  useEffect(() => {
    if (round && match !== undefined) reportCard({ index: round.index, scores: round.scores, strokes, finished, lie, settings }, match);
  }, [round, match, strokes, finished, lie, settings]);
  useEffect(() => () => { if (currentCard()?.watching) watchPlayer(null); }, []);
  if (!card) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${location.origin}/game?card=${card!.code}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { setCopied(false); }
  }

  const waiting = cardWaiting(card);
  const ready = card.players.find((p) => p.self)?.ready === card.match;

  return (
    <div data-card-hud="" className={`pointer-events-auto mt-2 rounded-lg bg-desk/90 p-2 text-xs text-ink backdrop-blur ${waiting ? "w-72 max-w-[80vw]" : "w-56 max-w-[60vw]"}`} onPointerDown={(e) => e.stopPropagation()}>
      {waiting ? (
        <div data-card-waiting="" className="mb-2 rounded-md border border-neon/60 bg-desk px-2 py-2">
          <p className="font-display text-base text-neon">Waiting for players</p>
          <p className="mt-1 text-muted">Share code <span className="font-semibold tracking-widest text-ink">{card.code}</span>. {card.timed ? "The throw timer starts after everyone here taps Ready." : "The round starts after everyone here taps Ready. This card has no throw timer."}</p>
          <button type="button" onClick={() => void copy()} className="mt-2 rounded-full border border-line px-2 py-1 font-semibold">{copied ? "Copied" : "Copy invite link"}</button>
        </div>
      ) : null}
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-2 font-semibold">
        <span>Card <span className="tracking-widest text-neon">{card.code}</span></span>
        <span className="text-muted">{card.players.length}/{CARD_SIZE} {open ? "▴" : "▾"}</span>
      </button>
      <ul className="mt-1 space-y-0.5">
        {card.players.map((p) => {
          const s = p.state && p.state.match === card.match ? p.state : null;
          const status = waiting ? (p.ready === card.match ? "Ready" : "Not ready") : !s ? "Joining" : s.index !== round?.index ? `Hole ${s.index + 1}` : s.finished ? `In · ${s.strokes}` : `${s.strokes} ${s.strokes === 1 ? "throw" : "throws"}`;
          return (
            <li key={p.id} className="flex items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color }} />
              {p.self ? <span className="min-w-0 flex-1 truncate">{p.name} (you)</span> : (
                <button type="button" aria-pressed={card.watching === p.id} title={card.watching === p.id ? "Back to your view" : `Watch ${p.name}`}
                  onClick={() => watchPlayer(card.watching === p.id ? null : p.id)}
                  className={`min-w-0 flex-1 truncate text-left underline decoration-dotted underline-offset-2 ${card.watching === p.id ? "font-semibold text-neon" : ""}`}>{p.name}</button>
              )}
              <span className={waiting && p.ready === card.match ? "font-semibold text-neon" : "text-muted"}>{status}</span>
              {waiting ? null : <span className="font-semibold tabular-nums">{total(card, p)}</span>}
            </li>
          );
        })}
      </ul>
      {waiting ? (
        <button type="button" onClick={() => setCardReady(!ready)} className={`mt-2 w-full rounded-full px-2 py-1.5 font-semibold ${ready ? "border border-neon text-neon" : "bg-neon text-desk"}`}>
          {ready ? "Ready ✓" : "I'm ready"}
        </button>
      ) : card.players.length === 1 ? <p className="mt-1 text-muted">Share code {card.code} so friends can join.</p> : null}
      {!card.timed ? <p className="mt-1 text-muted">No throw timer</p> : null}
      {card.watching ? <button type="button" onClick={() => watchPlayer(null)} className="mt-1 w-full rounded-full border border-neon px-2 py-1 font-semibold text-neon">Back to your view</button> : null}
      {open ? (
        <div className="mt-2 flex gap-2">
          {waiting ? null : <button type="button" onClick={() => void copy()} className="rounded-full border border-line px-2 py-1 font-semibold">{copied ? "Copied" : "Copy invite link"}</button>}
          <button type="button" onClick={() => { if (window.confirm("Leave this card?")) { void leaveCard(); ctx?.leave?.(); } }} className="rounded-full border border-line px-2 py-1 text-muted">Leave card</button>
        </div>
      ) : null}
    </div>
  );
}
