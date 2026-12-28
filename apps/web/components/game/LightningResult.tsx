"use client";

import { useState } from "react";
import { aceDisc, type AceReplay } from "@/lib/game/aces";
import { saveAce } from "@/lib/game/acesClient";
import { feet, holeLength } from "@/lib/game/holes";
import { strikeText, type Lightning } from "@/lib/game/lightning";
import { getCurrentUser } from "@/lib/storage";

type Saved = { id: string; createdAt: string; status: "idle" | "saving" | "saved" | "guest" | "error" };
const saves = new WeakMap<AceReplay, Saved>();

export default function LightningResult({ strike, onWatch, onDone }: { strike: Lightning; onWatch: (replay: AceReplay) => void; onDone: () => void }) {
  const replay = strike.replay;
  const [status, setStatus] = useState<Saved["status"]>(() => (replay && saves.get(replay)?.status) || "idle");
  if (!replay) return null;

  async function save() {
    if (!replay) return;
    const entry = saves.get(replay) ?? { id: crypto.randomUUID(), createdAt: new Date().toISOString(), status: "idle" as const };
    const set = (s: Saved["status"]) => { saves.set(replay, { ...entry, status: s }); setStatus(s); };
    set("saving");
    const { hole, settings } = replay;
    try {
      const result = await saveAce({
        replay, id: entry.id, holeId: hole.id, holeName: hole.name, distance: feet(holeLength(hole)), par: hole.par,
        disc: aceDisc(settings.discId, settings.stability), createdAt: entry.createdAt, lightning: strike.target,
      }, getCurrentUser()?.id ?? null);
      set(result);
    } catch {
      set("error");
    }
  }

  const note = status === "saved" ? "Replay saved to your profile."
    : status === "guest" ? "Replay saved in this browser. Log in to add it to your profile."
    : status === "error" ? "Could not save the replay. Please try again." : "";
  return (
    <div data-game="result" data-lightning-result="" role="dialog" aria-label="Lightning strike" className="absolute inset-x-3 bottom-3 z-40 max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border border-[#8cc8ff]/70 bg-desk/95 p-4 text-center text-ink sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:w-96 sm:-translate-x-1/2">
      <h2 className="font-display text-2xl text-[#ffe14d]">⚡ {strike.target === "player" ? "You got zapped!" : "Your disc got zapped!"}</h2>
      <p className="mt-1 text-sm">{strikeText(strike.target)}</p>
      {note ? <p role="status" className="mt-2 text-sm text-muted">{note}</p> : null}
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {status !== "saved" && status !== "guest" ? (
          <button type="button" disabled={status === "saving"} onClick={() => void save()} className="cursor-pointer rounded-full bg-neon px-4 py-2 text-sm font-semibold text-desk disabled:opacity-50">
            {status === "saving" ? "Saving…" : "Save replay to profile"}
          </button>
        ) : null}
        <button type="button" onClick={() => onWatch(replay)} className="cursor-pointer rounded-full border border-neon px-4 py-2 text-sm font-semibold text-neon">Watch replay</button>
        <button type="button" onClick={onDone} className="cursor-pointer rounded-full border border-line px-4 py-2 text-sm font-semibold hover:border-neon">Keep playing</button>
      </div>
    </div>
  );
}
