"use client";

import { useEffect, useRef, useState } from "react";
import type { Hole } from "@/lib/game/holes";
import { getCurrentUser } from "@/lib/storage";
import { clearDiscNotes, leaveLostDisc, loadDiscNotes, loadLostDiscs, ownerId, takeLostDisc } from "@/lib/game/lostDiscs";
import { RETURN_REWARD, type LostDisc, type StuckDisc } from "@/lib/game/stuckDisc";
import type { GameScene } from "./gameScene";
import StuckDiscGame from "./StuckDiscGame";
import { showLostDiscs } from "./lostDiscMarkers";

export default function LostDiscs({ hole, scene, stuck, sponsor, hidden, auto, onHold, onStuckDone, onReward }: {
  hole: Hole;
  scene: GameScene | null;
  stuck?: StuckDisc;
  sponsor?: string;
  hidden: boolean;
  auto?: boolean;
  onHold: (hold: boolean) => void;
  onStuckDone: (message: string) => void;
  onReward: () => void;
}) {
  const [discs, setDiscs] = useState<LostDisc[]>([]);
  const [found, setFound] = useState<LostDisc | null>(null);
  const [note, setNote] = useState("");
  const [ready, setReady] = useState(false);
  const [answered, setAnswered] = useState(false);
  const autoStuck = useRef<StuckDisc | null>(null);
  const user = typeof window === "undefined" ? null : getCurrentUser();
  const me = ownerId(user?.id ?? null);
  const myName = user?.profile?.name?.trim() || "A player";
  const mine = discs.filter((disc) => disc.ownerId === me);
  const waiting = !hidden && !stuck && (!ready || Boolean(found) || (!answered && mine.length > 0));

  useEffect(() => {
    let live = true;
    void loadLostDiscs(hole.id).then((next) => { if (live) { setDiscs(next); setReady(true); } });
    if (me) void loadDiscNotes(me).then((notes) => { if (live && notes[0]) setNote(notes[0].text); });
    return () => { live = false; };
  }, [hole.id, me]);

  useEffect(() => {
    if (!scene) return;
    return showLostDiscs(scene.scene, hole, discs);
  }, [scene, hole, discs]);

  useEffect(() => { onHold(waiting); }, [waiting, onHold]);
  useEffect(() => () => onHold(false), [onHold]);
  useEffect(() => {
    if (!auto || hidden) return;
    if (stuck) {
      if (autoStuck.current === stuck) return;
      autoStuck.current = stuck;
      void leave(stuck);
      onStuckDone("Auto-pilot left the disc in the tree.");
    } else if (found) void finishFound(found, true, "");
    else if (waiting && mine[0]) setAnswered(true);
  }, [auto, hidden, stuck, found, waiting]);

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
    setAnswered(true);
    if (left) return;
    const own = disc.ownerId === me;
    setDiscs((list) => list.filter((item) => item.id !== disc.id));
    const ok = await takeLostDisc(disc, { id: me, name: myName });
    if (!own && ok) onReward();
    setNote(own ? "You got your disc back." : ok ? `${message} You returned it to ${disc.ownerName} and earned ${RETURN_REWARD} coins.` : message);
  }

  if (hidden) return null;

  if (stuck) {
    return <StuckDiscGame stuck={stuck} sponsor={sponsor} onDone={(result) => {
      if (result.left) void leave(stuck);
      onStuckDone(result.message);
    }} />;
  }

  if (found) {
    return <StuckDiscGame stuck={found} sponsor={sponsor} ownerName={found.ownerName} mine={found.ownerId === me} recover onDone={(result) => { void finishFound(found, result.left, result.message); }} />;
  }

  return (
    <>
      {note ? (
        <p role="status" className="absolute left-1/2 top-16 z-30 max-w-[min(92%,360px)] -translate-x-1/2 rounded-lg bg-desk/90 px-3 py-2 text-center text-xs text-ink shadow-lg">
          {note}
          <button type="button" className="ml-2 font-semibold text-neon" onClick={() => { setNote(""); void clearDiscNotes(me); }}>OK</button>
        </p>
      ) : null}
      {waiting && mine[0] ? (
        <div data-lost-discs="" role="dialog" aria-label="Your disc is still in a tree" className="absolute inset-x-3 bottom-3 z-40 rounded-xl border border-neon bg-desk/95 p-3 text-center text-ink shadow-lg sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:w-[400px] sm:-translate-x-1/2">
          <h2 className="font-display text-2xl">Your disc is still in a tree</h2>
          <p className="mt-1 text-sm text-muted">It is still lodged up in the branches from an earlier round. The green marker shows where it is.</p>
          <button type="button" autoFocus onClick={() => setFound(mine[0])} className="mt-3 w-full rounded-full bg-neon px-5 py-2 font-semibold text-desk">Try to get it down</button>
          <button type="button" onClick={() => setAnswered(true)} className="mt-2 w-full rounded-full border border-line px-5 py-2 text-sm font-semibold text-ink">Leave it for now</button>
        </div>
      ) : discs.length ? (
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
