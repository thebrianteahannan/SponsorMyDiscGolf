"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import { MARSHAL_DURATION, marshalLine } from "@/lib/game/marshal";
import { useGameSetting } from "./RadioPanel";

export const SHOT_SECONDS = 30;
const KEY = "smdg-game-shot-clock";
const EVENT = "smdg:shot-clock";

function clockOn() {
  try { return window.localStorage.getItem(KEY) !== "0"; } catch { return true; }
}
function setClockOn(on: boolean) {
  try { window.localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* Ignore unavailable storage. */ }
  window.dispatchEvent(new Event(EVENT));
}

export function ShotClockToggle() {
  const on = useGameSetting(clockOn, EVENT);
  return (
    <button type="button" aria-pressed={on} onClick={() => setClockOn(!on)} className="cursor-pointer rounded-lg border border-line px-3 py-2 text-left text-sm font-semibold text-ink hover:border-neon">
      {on ? "Turn off shot clock" : "Turn on shot clock"}
    </button>
  );
}

type ClockRound = { wind: object; strokes: number; penalties: number; finished: boolean; history: string[]; water?: unknown; stuck?: unknown; marshal?: boolean };

export default function ShotClock<R extends ClockRound>({ round, setRound, setMessage, paused, noScene }: {
  round: R;
  setRound: Dispatch<SetStateAction<R>>;
  setMessage: (text: string) => void;
  paused: boolean;
  noScene: boolean;
}) {
  const on = useGameSetting(clockOn, EVENT);
  const anchor = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(SHOT_SECONDS);
  const turn = round.wind;
  const [penalizedOn, setPenalizedOn] = useState<object | null>(null);
  const penalized = penalizedOn === turn;
  const [line, setLine] = useState("");
  const remaining = useRef(SHOT_SECONDS);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    void Promise.resolve().then(() => setSlot(anchor.current?.parentElement?.querySelector<HTMLElement>('[data-game="camera"]') ?? null));
  }, []);
  const idle = paused || round.finished || Boolean(round.water || round.stuck);
  const running = on && !idle && !round.marshal && !penalized;

  useEffect(() => {
    if (!running) return;
    remaining.current = SHOT_SECONDS;
    void Promise.resolve().then(() => setLeft(SHOT_SECONDS));
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = Math.min(1, (now - last) / 1000);
      last = now;
      const scene = anchor.current?.parentElement;
      if (!scene || document.hidden || scene.getClientRects().length === 0) return;
      const busy = scene.hasAttribute("data-exploring") || Boolean(scene.querySelector('[data-game="skills"] > details[open] [data-stat-balance][open]')) || document.querySelector('#game-fullscreen-drawer[data-open="true"]') ||
        [...scene.querySelectorAll<HTMLElement>("[role=dialog], [data-sandbag-card]")].some((n) => !n.hidden);
      if (busy) return;
      remaining.current = Math.max(0, remaining.current - delta);
      setLeft(Math.ceil(remaining.current));
      if (remaining.current > 0) return;
      window.clearInterval(timer);
      setPenalizedOn(turn);
      scene.dispatchEvent(new CustomEvent("smdg:open-game-popup"));
      setRound((r) => ({ ...r, strokes: r.strokes + 1, penalties: r.penalties + 1, marshal: true, history: [...r.history, "Slow play — one penalty stroke."] }));
      setMessage("Too slow! The marshal gave you a one-stroke penalty.");
    }, 200);
    return () => window.clearInterval(timer);
  }, [running, turn, setRound, setMessage]);

  const active = Boolean(round.marshal);
  useEffect(() => {
    const scene = anchor.current?.parentElement;
    if (!active || !scene) return;
    const done = () => setRound((r) => ({ ...r, marshal: false }));
    const heard = (e: Event) => {
      const text = (e as CustomEvent<string>).detail;
      if (text) setLine(text); else done();
    };
    scene.addEventListener("smdg:marshal-line", heard);
    scene.dispatchEvent(new CustomEvent("smdg:marshal", { detail: true }));
    const fallback = window.setTimeout(done, (noScene ? 4 : MARSHAL_DURATION + 3) * 1000);
    return () => {
      window.clearTimeout(fallback);
      scene.removeEventListener("smdg:marshal-line", heard);
      scene.dispatchEvent(new CustomEvent("smdg:marshal", { detail: false }));
      setLine("");
    };
  }, [active, noScene, setRound]);

  return (
    <div ref={anchor} data-shot-clock="" className="contents">
      {running && slot ? createPortal(
        <div
          role="timer"
          data-shot-timer=""
          aria-label={`Shot clock: ${left} seconds`}
          title={`Throw within ${SHOT_SECONDS} seconds or the marshal adds a penalty stroke`}
          className={`order-first flex items-center whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-bold tabular-nums max-sm:px-2 max-sm:text-xs ${left <= 10 ? "bg-red-600 text-white" : "bg-desk/85 text-ink"}`}
        >
          ⏱ {left}s
        </div>, slot) : null}
      {active ? (
        <div data-game="result" data-marshal="" role="dialog" aria-label="Slow play penalty" className="absolute inset-x-3 bottom-3 z-40 rounded-xl border border-red-400/70 bg-desk/95 p-3 text-center text-ink sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:w-96 sm:-translate-x-1/2">
          <h2 className="font-display text-2xl text-red-400">Slow play · +1 stroke</h2>
          <p role="status" className="mt-1 min-h-6 text-sm">{line || marshalLine(0)}</p>
          <button type="button" onClick={() => setRound((r) => ({ ...r, marshal: false }))} className="mt-2 cursor-pointer rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:border-neon">Skip</button>
        </div>
      ) : null}
    </div>
  );
}
