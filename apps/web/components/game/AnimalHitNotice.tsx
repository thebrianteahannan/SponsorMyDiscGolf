"use client";

import { useEffect, useState } from "react";
import { aceDisc, type AceReplay } from "@/lib/game/aces";
import { saveAce } from "@/lib/game/acesClient";
import { animalIcon, type AnimalStrike } from "@/lib/game/animals";
import { feet, holeLength } from "@/lib/game/holes";
import { getCurrentUser } from "@/lib/storage";

type Status = "saving" | "saved" | "guest" | "error";
const saves = new WeakMap<AceReplay, { id: string; createdAt: string; result: Promise<Status> }>();

function save(hit: AnimalStrike, replay: AceReplay, retry = false) {
  const prior = saves.get(replay);
  if (prior && !retry) return prior.result;
  const id = prior?.id ?? crypto.randomUUID(), createdAt = prior?.createdAt ?? new Date().toISOString();
  const { hole, settings } = replay;
  const result = saveAce({
    replay, id, holeId: hole.id, holeName: hole.name, distance: feet(holeLength(hole)), par: hole.par,
    disc: aceDisc(settings.discId, settings.stability), createdAt, animal: hit.kind,
  }, getCurrentUser()?.id ?? null).catch((): Status => "error");
  saves.set(replay, { id, createdAt, result });
  return result;
}

export default function AnimalHitNotice({ hit, hidden, onWatch, onDone }: { hit: AnimalStrike; hidden: boolean; onWatch: (replay: AceReplay) => void; onDone: () => void }) {
  const replay = hit.replay;
  const [status, setStatus] = useState<Status>("saving");

  useEffect(() => {
    if (replay) void save(hit, replay).then(setStatus);
  }, [hit, replay]);

  if (!replay || hidden) return null;
  const note = status === "saving" ? "Saving replay…" : status === "saved" ? "Replay saved to your profile."
    : status === "guest" ? "Replay saved in this browser. Log in to add it to your profile." : "Could not save the replay.";
  return (
    <aside data-animal-hit="" aria-label="Animal bonk" className="absolute left-1/2 top-24 z-30 w-[340px] max-w-[calc(100%-24px)] -translate-x-1/2 rounded-xl border border-[#ffc94d]/70 bg-desk/95 p-3 pr-8 text-ink shadow-lg max-sm:top-auto max-sm:bottom-40" onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" aria-label="Dismiss animal bonk" onClick={onDone} className="absolute right-2 top-2 cursor-pointer px-1 text-sm text-muted hover:text-ink">✕</button>
      <p className="text-sm font-semibold">{animalIcon(hit.kind)} You bonked a {hit.kind}!</p>
      <p role="status" className="mt-0.5 text-xs text-muted">{note}</p>
      <div className="mt-2 flex gap-2 text-xs">
        <button type="button" onClick={() => onWatch(replay)} className="cursor-pointer rounded-full border border-neon px-3 py-1 font-semibold text-neon">Watch replay</button>
        {status === "error" ? <button type="button" onClick={() => { setStatus("saving"); void save(hit, replay, true).then(setStatus); }} className="cursor-pointer rounded-full bg-neon px-3 py-1 font-semibold text-desk">Try again</button> : null}
      </div>
    </aside>
  );
}
