"use client";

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

export default function MarshalEncounter({ hud, onSkip }: { hud: MarshalHud; onSkip: () => void }) {
  const fighting = hud.phase === "fight";
  return (
    <div data-game="result" data-marshal="" role="dialog" aria-label="Marshal call" className="absolute inset-x-3 bottom-3 z-50 rounded-xl border border-red-400/70 bg-desk/95 p-3 text-center text-ink sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:w-[26rem] sm:-translate-x-1/2">
      <h2 className="font-display text-2xl text-red-400">{hud.cleared ? "No penalty" : "Slow play"}</h2>
      <p role="status" className="mt-1 min-h-6 text-sm">{hud.line}</p>
      {fighting || hud.phase === "finishPick" || hud.phase === "lose" ? (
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
        <div className="mt-2 grid grid-cols-3 gap-2">
          {(["jab", "kick", "block"] as const).map((move) => (
            <button key={move} type="button" onClick={() => act(move)} className="min-h-11 cursor-pointer rounded-lg border border-line text-sm font-semibold capitalize hover:border-neon">{move}</button>
          ))}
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
  );
}
