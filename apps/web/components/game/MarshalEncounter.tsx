"use client";

import { useEffect } from "react";
import { MARSHAL_CHOICES, MARSHAL_FINISHES, type MarshalHud } from "@/lib/game/marshal";

function act(detail: string) {
  document.querySelector('[data-game="scene"]')?.dispatchEvent(new CustomEvent("smdg:marshal-act", { detail }));
}

function Bar({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="text-left">
      <div className="mb-0.5 flex justify-between text-xs font-semibold"><span>{label}</span><span>{value}</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-black/40"><div className={`h-full ${tone}`} style={{ width: `${value}%` }} /></div>
    </div>
  );
}

const KEYS: Record<string, string> = {
  ArrowLeft: "back", KeyA: "back", ArrowRight: "forward", KeyD: "forward",
  ArrowDown: "down", KeyS: "down", ArrowUp: "jump", KeyW: "jump", Space: "jump",
  KeyJ: "jab", KeyK: "kick", KeyL: "block", KeyU: "jumpkick",
};

function HoldButton({ label, hold }: { label: string; hold: string }) {
  const set = (on: boolean) => act(`${hold}-${on ? "down" : "up"}`);
  return (
    <button
      type="button"
      onPointerDown={(e) => { e.preventDefault(); set(true); }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onPointerLeave={() => set(false)}
      className="min-h-9 cursor-pointer rounded-lg border border-line text-sm font-semibold hover:border-neon"
    >{label}</button>
  );
}

export default function MarshalEncounter({ hud, onSkip }: { hud: MarshalHud; onSkip: () => void }) {
  const fighting = hud.phase === "fight";
  const flip = Boolean(hud.flip);
  useEffect(() => {
    if (!fighting) return;
    const held = new Set<string>();
    const moveOf = (code: string) => {
      const move = KEYS[code];
      return flip && move === "back" ? "forward" : flip && move === "forward" ? "back" : move;
    };
    const down = (e: KeyboardEvent) => {
      const move = moveOf(e.code);
      if (!move) return;
      e.preventDefault();
      if (move === "back" || move === "forward" || move === "down" || move === "block") {
        if (!held.has(move)) { held.add(move); act(`${move}-down`); }
        return;
      }
      if (!e.repeat) act(move);
    };
    const up = (e: KeyboardEvent) => {
      const move = moveOf(e.code);
      if (!move || !held.has(move)) return;
      held.delete(move);
      act(`${move}-up`);
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      for (const move of held) act(`${move}-up`);
    };
  }, [fighting, flip]);

  return (
    <>
      {fighting ? (
        <div className="pointer-events-none absolute inset-x-3 top-14 z-50 rounded-xl border border-red-400/70 bg-desk/90 p-2 text-ink sm:inset-x-auto sm:left-1/2 sm:w-[28rem] sm:-translate-x-1/2">
          <div className="grid grid-cols-2 gap-3">
            <Bar label="You" value={hud.you} tone="bg-neon" />
            <Bar label="Marshal" value={hud.foe} tone="bg-red-400" />
          </div>
          <p role="status" className="mt-1 min-h-5 text-center text-sm">{hud.line}</p>
        </div>
      ) : null}
    <div data-game="result" data-marshal="" role="dialog" aria-label="Marshal call" className={`absolute inset-x-3 bottom-3 z-50 rounded-xl border border-red-400/70 bg-desk/95 text-center text-ink sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:-translate-x-1/2 ${fighting ? "p-2 sm:w-[32rem]" : "p-3 sm:w-[28rem]"}`}>
      {fighting ? null : <h2 className="font-display text-2xl text-red-400">{hud.cleared ? "No penalty" : "Slow play"}</h2>}
      {fighting ? null : <p role="status" className="mt-1 min-h-5 text-sm">{hud.line}</p>}
      {!fighting && (hud.phase === "finishPick" || hud.phase === "lose") ? (
        <div className="mt-2 grid grid-cols-2 gap-3">
          <Bar label="You" value={hud.you} tone="bg-neon" />
          <Bar label="Marshal" value={hud.foe} tone="bg-red-400" />
        </div>
      ) : null}
      {hud.phase === "choose" ? (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {MARSHAL_CHOICES.map((choice) => (
            <button key={choice.id} type="button" onClick={() => act(choice.id)} className="min-h-10 cursor-pointer rounded-lg border border-line px-2 text-sm font-semibold hover:border-neon">{choice.label}</button>
          ))}
        </div>
      ) : null}
      {fighting ? (
        <div className="mt-2 grid gap-2">
          <div className="grid grid-cols-4 gap-2">
            {flip ? <HoldButton label="Forward" hold="forward" /> : <HoldButton label="Back" hold="back" />}
            {flip ? <HoldButton label="Back" hold="back" /> : <HoldButton label="Forward" hold="forward" />}
            <HoldButton label="Crouch" hold="down" />
            <button type="button" onClick={() => act("jump")} className="min-h-9 cursor-pointer rounded-lg border border-line text-sm font-semibold hover:border-neon">Jump</button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <button type="button" onClick={() => act("jab")} className="min-h-9 cursor-pointer rounded-lg border border-line text-sm font-semibold hover:border-neon">Punch</button>
            <button type="button" onClick={() => act("kick")} className="min-h-9 cursor-pointer rounded-lg border border-line text-sm font-semibold hover:border-neon">Kick</button>
            <button type="button" onClick={() => act("jumpkick")} className="min-h-9 cursor-pointer rounded-lg border border-line text-sm font-semibold hover:border-neon">Jump kick</button>
            <HoldButton label="Block" hold="block" />
          </div>
          <p className="hidden text-[11px] text-ink/70 sm:block">A/D move · S crouch · W jump · J punch · K kick · L block</p>
        </div>
      ) : null}
      {hud.phase === "finishPick" ? (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {MARSHAL_FINISHES.map((finish) => (
            <button key={finish.id} type="button" onClick={() => act(finish.id)} className="min-h-10 cursor-pointer rounded-lg border border-line px-2 text-sm font-semibold hover:border-neon">{finish.label}</button>
          ))}
          <button type="button" onClick={() => act("leave")} className="min-h-10 cursor-pointer rounded-lg border border-line px-2 text-sm font-semibold hover:border-neon">Walk away</button>
        </div>
      ) : null}
      <button type="button" onClick={onSkip} className="mt-2 cursor-pointer rounded-full border border-line px-4 py-1.5 text-sm font-semibold hover:border-neon">Skip</button>
    </div>
    </>
  );
}
