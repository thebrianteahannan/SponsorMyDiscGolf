"use client";

import { useEffect, useRef, useState } from "react";
import { GLOW_EVENT, glowMode, setGlowMode } from "@/lib/game/glow";

const KEY = "smdg-glow-ask";

function answered() {
  try { return sessionStorage.getItem(KEY) === new Date().toDateString(); } catch { return false; }
}

function markAnswered() {
  try { sessionStorage.setItem(KEY, new Date().toDateString()); } catch { /* Storage may be unavailable. */ }
}

/** Offers glow golf when the course is dark and glow is off. */
export default function GlowAsk() {
  const card = useRef<HTMLDivElement>(null);
  const [ask, setAsk] = useState(false);

  useEffect(() => {
    let canvas: HTMLCanvasElement | null = null;
    const watch = new MutationObserver(() => check());
    function check() {
      const scene = card.current?.closest<HTMLElement>('[data-game="scene"]');
      const next = scene?.querySelector("canvas") ?? null;
      if (next !== canvas) {
        canvas = next;
        watch.disconnect();
        if (canvas) watch.observe(canvas, { attributes: true, attributeFilter: ["data-night"] });
      }
      const ready = Boolean(scene?.querySelector('[data-game="skills"]:not([disabled])'));
      const blocked = !scene || !ready || Boolean(scene.querySelector('[data-game="result"]'))
        || [...scene.querySelectorAll<HTMLElement>("[role=dialog]")].some((n) => n !== card.current && !n.hidden);
      setAsk(Boolean(canvas?.hasAttribute("data-night")) && glowMode() === "off" && !answered() && !blocked);
    }
    const timer = window.setInterval(check, 400);
    window.addEventListener(GLOW_EVENT, check);
    check();
    return () => {
      window.clearInterval(timer);
      watch.disconnect();
      window.removeEventListener(GLOW_EVENT, check);
    };
  }, []);

  function choose(on: boolean) {
    markAnswered();
    if (on) setGlowMode("glow");
    setAsk(false);
  }

  return (
    <div ref={card} data-glow-ask="" role="dialog" aria-label="Glow golf" hidden={!ask} className="absolute inset-x-3 top-[calc(7rem+var(--weather-offset,0px))] z-40 rounded-xl border border-neon/60 bg-desk/95 p-3 text-center text-ink shadow-lg sm:inset-x-auto sm:left-1/2 sm:top-14 sm:w-80 sm:-translate-x-1/2 [&[hidden]]:hidden">
      <p className="text-sm font-semibold">It&apos;s dark out. Switch to glow golf?</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => choose(true)} className="min-h-9 cursor-pointer rounded-lg border border-neon px-2 text-sm font-semibold text-neon hover:brightness-125">Glow golf</button>
        <button type="button" onClick={() => choose(false)} className="min-h-9 cursor-pointer rounded-lg border border-line px-2 text-sm font-semibold hover:border-neon">Not now</button>
      </div>
    </div>
  );
}
