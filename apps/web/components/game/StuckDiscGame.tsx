"use client";

import { useEffect, useRef, useState } from "react";
import { RETRIEVER_REACH, STUCK_MISSES, type StuckDisc } from "@/lib/game/stuckDisc";
import { formatDistance, useDistanceUnit } from "@/lib/game/units";
import { hasRetriever } from "./retriever";
import { ART_H, ART_W, DISC_X, DISC_Y, drawStuckDisc, type StuckArt } from "./stuckDiscArt";

const NEEDED = 3;
const HIT_LINES = ["Thwack! It wobbled.", "Bonk! It's hanging by a leaf.", "Timber! Your disc is free!"];
const MISS_LINES = ["Whiffed it. The tree looks smug.", "Just leaves that time.", "Close! A squirrel is judging you.", "The stick went on its own adventure."];

export default function StuckDiscGame({ stuck, sponsor = "", ownerName = "", mine = true, recover = false, onDone }: { stuck: StuckDisc; sponsor?: string; ownerName?: string; mine?: boolean; recover?: boolean; onDone: (result: { left: boolean; message: string }) => void }) {
  const unit = useDistanceUnit();
  const canvas = useRef<HTMLCanvasElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const [retriever] = useState(() => hasRetriever(sponsor) && stuck.height <= RETRIEVER_REACH);
  const shortStick = hasRetriever(sponsor) && stuck.height > RETRIEVER_REACH;
  const [hits, setHits] = useState(0);
  const [zone, setZone] = useState({ center: 0.5, width: 0.22 });
  const [line, setLine] = useState("Toss a stick when the marker is in the green.");
  const [busy, setBusy] = useState(false);
  const [freed, setFreed] = useState<"" | "stick" | "retriever">("");
  const [failed, setFailed] = useState(false);
  const [poking, setPoking] = useState(false);
  const art = useRef<StuckArt>({ time: 0, color: stuck.color, hits: 0, shake: 0, fall: 0, toss: null, poke: null, sponsor, leaves: [] });
  const game = useRef({ phase: 0, marker: 0, zone: { center: 0.5, width: 0.22 }, misses: 0, falling: false, method: "stick" as "stick" | "retriever" });

  useEffect(() => {
    let id = 0;
    let last = performance.now();
    const burst = (n: number) => {
      for (let i = 0; i < n; i++) art.current.leaves.push({ x: DISC_X + (Math.random() - 0.5) * 50, y: DISC_Y + (Math.random() - 0.5) * 20, vx: (Math.random() - 0.5) * 80, vy: -20 - Math.random() * 40, life: 0 });
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const a = art.current, g = game.current;
      a.time += dt;
      a.shake = Math.max(0, a.shake - dt * 2);
      if (!a.toss && a.poke === null && !g.falling) {
        g.phase += dt * (2.6 + a.hits * 0.5);
        g.marker = 0.5 + Math.sin(g.phase) * 0.5;
        if (marker.current) marker.current.style.left = `${g.marker * 100}%`;
      }
      if (a.toss) {
        a.toss.t += dt / 0.45;
        if (a.toss.t >= 1) {
          if (a.toss.hit) {
            a.hits++;
            a.shake = 1;
            burst(10);
            setHits(a.hits);
            setLine(HIT_LINES[a.hits - 1]);
            if (a.hits >= NEEDED) g.falling = true;
            else {
              g.zone = { center: 0.25 + Math.random() * 0.5, width: g.zone.width };
              setZone(g.zone);
            }
          } else {
            g.misses++;
            burst(3);
            if (g.misses >= STUCK_MISSES) {
              setFailed(true);
              setLine("The disc is still stuck. You'll have to leave it.");
            } else {
              setLine(MISS_LINES[(g.misses - 1) % MISS_LINES.length]);
              g.zone = { ...g.zone, width: Math.min(0.45, g.zone.width + 0.05) };
              setZone(g.zone);
            }
          }
          a.toss = null;
          if (!g.falling) setBusy(false);
        }
      }
      if (a.poke !== null && a.poke < 1) {
        a.poke = Math.min(1, a.poke + dt / 1.6);
        if (a.poke > 0.62) a.shake = 0.6;
        if (a.poke >= 1) {
          burst(14);
          g.falling = true;
          setLine("One poke and it's down!");
        }
      }
      if (g.falling && a.fall < 1) {
        a.fall = Math.min(1, a.fall + dt / 0.7);
        if (a.fall >= 1) {
          a.poke = null;
          setFreed(g.method);
        }
      }
      a.leaves = a.leaves.filter((l) => (l.life += dt) < 1.4);
      for (const l of a.leaves) {
        l.vy += 120 * dt;
        l.x += l.vx * dt;
        l.y += l.vy * dt;
      }
      if (canvas.current) drawStuckDisc(canvas.current, a);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);

  function toss() {
    const a = art.current, g = game.current;
    if (busy || a.toss || a.poke !== null || g.falling) return;
    const off = g.marker - g.zone.center;
    const hit = Math.abs(off) <= g.zone.width / 2;
    a.toss = { t: 0, hit, offset: off * 160 };
    setBusy(true);
  }

  function poke() {
    const a = art.current, g = game.current;
    if (busy || a.toss || a.poke !== null || g.falling) return;
    g.method = "retriever";
    a.poke = 0;
    setPoking(true);
    setBusy(true);
    setLine("Extending your retriever…");
  }

  function finish() {
    const whose = mine ? "your disc" : `${ownerName || "their"}'s disc`;
    onDone({ left: false, message: freed === "retriever"
      ? `You poked ${whose} down with your ${sponsor ? `${sponsor} ` : ""}disc retriever.`
      : `You knocked ${whose} down.` });
  }

  function leave() {
    onDone({ left: true, message: mine
      ? "You left your disc in the tree. You can try again on a later round, or hope someone finds it."
      : "You left the disc in the tree." });
  }

  return (
    <div data-game="result" data-stuck-disc="" role="dialog" aria-label="Disc stuck in a tree" className="absolute inset-x-3 bottom-3 z-40 max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border border-neon/50 bg-desk/95 p-3 text-center text-ink sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:w-[400px] sm:-translate-x-1/2">
      <h2 className="font-display text-2xl">{recover && mine ? "Your disc is still in a tree" : mine ? "Disc stuck in a tree!" : "A disc is stuck in a tree!"}</h2>
      <p className="text-xs text-muted">{ownerName && !mine ? `${ownerName}'s disc is` : "It's"} lodged {formatDistance(stuck.height, unit)} up.{mine && !recover ? " No penalty, and you'll play from beneath it." : ""}</p>
      <canvas ref={canvas} width={ART_W} height={ART_H} className="mx-auto mt-2 block h-auto max-h-[30vh] w-auto max-w-full rounded-lg" aria-hidden="true" />
      <p role="status" className="mt-2 min-h-5 text-sm font-semibold">{line}</p>
      {freed ? (
        <button type="button" autoFocus onClick={finish} className="mt-2 w-full rounded-full bg-neon px-5 py-2 font-semibold text-desk">{mine ? (recover ? "Got my disc back" : "Play from beneath the tree") : "Return the disc"}</button>
      ) : failed ? (
        <button type="button" autoFocus onClick={leave} className="mt-2 w-full rounded-full bg-neon px-5 py-2 font-semibold text-desk">Leave it in the tree</button>
      ) : poking ? null : (
        <>
          <div className="mt-2 flex items-center justify-center gap-1.5" aria-label={`${hits} of ${NEEDED} hits`}>
            {Array.from({ length: NEEDED }, (_, i) => <span key={i} className={`h-2.5 w-8 rounded-full ${i < hits ? "bg-neon" : "bg-line"}`} />)}
          </div>
          <div className="relative mt-2 h-5 overflow-hidden rounded-full bg-inset">
            <div data-stuck-zone="" className="absolute inset-y-0 bg-neon/70" style={{ left: `${(zone.center - zone.width / 2) * 100}%`, width: `${zone.width * 100}%` }} />
            <div ref={marker} data-stuck-marker="" className="absolute inset-y-0 w-1.5 -translate-x-1/2 bg-white" style={{ left: "50%" }} />
          </div>
          <button type="button" autoFocus aria-disabled={busy} onClick={toss} className="mt-2 w-full rounded-full bg-neon px-5 py-2 font-semibold text-desk aria-disabled:opacity-50">Toss a stick</button>
          {retriever ? (
            <button type="button" disabled={busy} onClick={poke} className="mt-2 w-full rounded-full border border-[#e0662f] px-5 py-2 text-sm font-semibold text-[#f39a6f] disabled:opacity-50">
              Poke it down with your disc retriever
              {sponsor ? <span className="block text-xs font-normal text-ink">Sponsored by {sponsor}</span> : null}
            </button>
          ) : shortStick ? (
            <p className="mt-2 text-xs text-muted">Your disc retriever only reaches {formatDistance(RETRIEVER_REACH, unit)}. This one is too high.</p>
          ) : (
            <p className="mt-2 text-xs text-muted">Tip: pack a disc retriever in your disc bag to poke stuck discs right down.</p>
          )}
          <button type="button" disabled={busy} onClick={leave} className="mt-2 w-full rounded-full border border-line px-5 py-2 text-sm font-semibold text-ink disabled:opacity-50">Leave it in the tree</button>
        </>
      )}
      {poking && sponsor ? <p className="mt-1 text-sm font-semibold text-[#f39a6f]">Disc retriever sponsored by {sponsor}</p> : null}
    </div>
  );
}
