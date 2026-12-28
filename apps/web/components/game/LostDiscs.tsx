"use client";

import { useEffect, useState } from "react";
import type { Hole } from "@/lib/game/holes";
import { getCurrentUser } from "@/lib/storage";
import { clearDiscNotes, leaveLostDisc, loadDiscNotes, loadLostDiscs, ownerId, takeLostDisc } from "@/lib/game/lostDiscs";
import { RETURN_REWARD, type LostDisc, type StuckDisc } from "@/lib/game/stuckDisc";
import type { GameScene } from "./gameScene";
import StuckDiscGame from "./StuckDiscGame";
import { showLostDiscs } from "./lostDiscMarkers";

export default function LostDiscs({ hole, scene, stuck, sponsor, hidden, onStuckDone, onReward }: {
  hole: Hole;
  scene: GameScene | null;
  stuck?: StuckDisc;
  sponsor?: string;
  hidden: boolean;
  onStuckDone: (message: string) => void;
  onReward: () => void;
}) {
  const [discs, setDiscs] = useState<LostDisc[]>([]);
  const [found, setFound] = useState<LostDisc | null>(null);
  const [note, setNote] = useState("");
  const user = typeof window === "undefined" ? null : getCurrentUser();
  const me = ownerId(user?.id ?? null);
  const myName = user?.profile?.name?.trim() || "A player";

  useEffect(() => {
    let live = true;
    void loadLostDiscs(hole.id).then((next) => { if (live) setDiscs(next); });
    if (me) void loadDiscNotes(me).then((notes) => { if (live && notes[0]) setNote(notes[0].text); });
    return () => { live = false; };
  }, [hole.id, me]);

  useEffect(() => {
    if (!scene) return;
    return showLostDiscs(scene.scene, hole, discs);
  }, [scene, hole, discs]);

  async function leave(stuckDisc: StuckDisc) {
    const disc: LostDisc = {
      ...stuckDisc,
      id: crypto.randomUUID(),
      holeId: hole.id,
      ownerId: me,
      ownerName: myName,
      createdAt: new Date().toISOString(),
    };
    setDiscs((list) => [...list, disc]);
    await leaveLostDisc(disc);
  }

  async function finishFound(disc: LostDisc, left: boolean, message: string) {
    setFound(null);
    if (left) return;
    const mine = disc.ownerId === me;
    setDiscs((list) => list.filter((item) => item.id !== disc.id));
    const ok = await takeLostDisc(disc, { id: me, name: myName });
    if (!mine && ok) onReward();
    setNote(mine ? "You got your disc back." : ok ? `${message} You returned it to ${disc.ownerName} and earned ${RETURN_REWARD} coins.` : message);
  }

  if (hidden) return null;

  if (stuck) {
    return <StuckDiscGame stuck={stuck} sponsor={sponsor} onDone={(result) => {
      if (result.left) void leave(stuck);
      onStuckDone(result.message);
    }} />;
  }

  if (found) {
    return <StuckDiscGame stuck={found} sponsor={sponsor} ownerName={found.ownerName} mine={found.ownerId === me} onDone={(result) => { void finishFound(found, result.left, result.message); }} />;
  }

  return (
    <>
      {note ? (
        <p role="status" className="absolute left-1/2 top-16 z-30 max-w-[min(92%,360px)] -translate-x-1/2 rounded-lg bg-desk/90 px-3 py-2 text-center text-xs text-ink shadow-lg">
          {note}
          <button type="button" className="ml-2 font-semibold text-neon" onClick={() => { setNote(""); void clearDiscNotes(me); }}>OK</button>
        </p>
      ) : null}
      {discs.length ? (
        <div data-lost-discs="" className="absolute bottom-28 right-3 z-20 flex max-w-[220px] flex-col gap-1">
          {discs.slice(0, 3).map((disc) => (
            <button key={disc.id} type="button" onClick={() => setFound(disc)} className="cursor-pointer rounded-lg border border-line bg-desk/90 px-2 py-1.5 text-left text-xs font-semibold text-ink hover:border-neon">
              {disc.ownerId === me ? "Your disc is still in a tree" : `${disc.ownerName}'s disc is in a tree`}
              <span className="mt-0.5 block font-normal text-muted">Try to get it down</span>
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}
