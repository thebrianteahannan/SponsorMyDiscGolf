"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { AceReplay as ReplayData } from "@/lib/game/aces";
import { basketOf, teeOf } from "@/lib/game/holes";
import { DISCS, describeWind, simulateThrow } from "@/lib/game/physics";
import { applyStrike, strikeTitle } from "@/lib/game/lightning";
import { animalIcon, animalTitle, applyAnimalHit } from "@/lib/game/animals";
import type { GameScene } from "./gameScene";

export default function AceReplay({ replay, onClose, at }: { replay: ReplayData; onClose: () => void; at?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<GameScene | null>(null);
  const [portalContainer] = useState<Element>(() => document.fullscreenElement ?? document.body);
  const [run, setRun] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "playing" | "done" | "error">("loading");
  const strike = replay.lightning;
  const animal = replay.animal;
  const label = strike ? "Lightning replay" : animal ? "Animal bonk replay" : "Ace replay";
  const simulation = useMemo(() => {
    const start = strike?.lie ?? animal?.lie ?? teeOf(replay.hole);
    const sim = simulateThrow(replay.hole, start, replay.settings, replay.wind);
    return strike ? applyStrike(replay.hole, start, sim, strike) : animal ? applyAnimalHit(replay.hole, start, sim, animal) : sim;
  }, [replay, strike, animal]);
  const wind = describeWind(replay.wind, replay.settings.aim);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    let attempts = 0;
    let mounted: GameScene | null = null;
    void import("./gameScene").then(({ mountGameScene }) => {
      const start = () => {
        if (cancelled || !canvasRef.current) return;
        try {
          if (replay.lightning) canvasRef.current.setAttribute("data-lightning-replay", replay.lightning.glow ?? "off");
          if (replay.animal) canvasRef.current.setAttribute("data-animal-replay", "");
          canvasRef.current.setAttribute("data-sky-time", String(at ? Date.parse(at) : Date.now()));
          mounted = mountGameScene(canvasRef.current, replay.hole);
          if (!mounted && attempts++ < 20) {
            timer = window.setTimeout(start, 150);
            return;
          }
          if (!mounted) {
            setStatus("error");
            return;
          }
          sceneRef.current = mounted;
          const disc = DISCS.find((d) => d.id === replay.settings.discId) ?? DISCS[0];
          mounted.update({
            lie: replay.lightning?.lie ?? replay.animal?.lie ?? teeOf(replay.hole),
            aim: replay.settings.aim,
            preview: [],
            color: disc.color,
            settings: replay.settings,
            avatar: replay.avatar,
            camera: "player",
            wind: replay.wind,
          });
          setStatus("ready");
          timer = window.setTimeout(() => {
            if (cancelled || !mounted) return;
            setStatus("playing");
            mounted.play(simulation, disc.color, () => {
              if (cancelled || !mounted) return;
              if (replay.lightning || replay.animal) { setStatus("done"); return; }
              mounted.update({
                lie: basketOf(replay.hole),
                aim: replay.settings.aim,
                preview: [],
                color: disc.color,
                settings: replay.settings,
                avatar: replay.avatar,
                camera: "player",
                wind: replay.wind,
                celebrate: true,
              });
              setStatus("done");
            });
          }, 800);
        } catch {
          setStatus("error");
        }
      };
      start();
    }).catch(() => {
      if (!cancelled) setStatus("error");
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      mounted?.dispose();
      sceneRef.current = null;
    };
  }, [replay, run, simulation, at]);

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/80 p-3 sm:p-6"
      style={{ position: "fixed", zIndex: 100 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div role="dialog" aria-modal="true" aria-label={label} className="w-full max-w-5xl rounded-2xl border border-line bg-card p-3 text-ink sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl">{label}</h2>
            <p className="text-sm text-muted">{replay.hole.name}</p>
          </div>
          <button type="button" autoFocus onClick={onClose} className="rounded-full border border-line px-4 py-2 text-sm font-semibold">
            Close
          </button>
        </div>
        <div className="relative overflow-hidden rounded-xl border border-line bg-[#23452b]">
          <canvas key={run} ref={canvasRef} className="block h-[55vh] min-h-[280px] w-full sm:h-[60vh]" aria-label={strike ? "3D lightning replay" : animal ? "3D animal bonk replay" : "3D ace replay"} />
          <div className="pointer-events-none absolute left-3 top-3 rounded-lg bg-desk/85 px-3 py-2 text-sm">
            Replay · Wind {wind.speed} mph · {wind.label}
          </div>
          {status === "loading" || status === "error" ? (
            <div className="absolute inset-0 flex items-center justify-center bg-desk/80 p-4 text-center">
              {status === "error" ? "Could not load the 3D replay." : "Loading replay…"}
            </div>
          ) : null}
          {status === "done" ? (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 text-center">
              <span className="inline-block rounded-xl bg-desk/95 px-5 py-2 font-display text-3xl text-neon">{strike ? `⚡ ${strikeTitle(strike.target)}` : animal ? `${animalIcon(animal.kind)} ${animalTitle(animal.kind)}` : "Ace!"}</span>
            </div>
          ) : null}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {status === "done" || status === "error" ? (
            <button
              type="button"
              onClick={() => { setStatus("loading"); setRun((n) => n + 1); }}
              className="rounded-full bg-neon px-5 py-2 font-semibold text-desk"
            >
              Watch again
            </button>
          ) : null}
        </div>
      </div>
    </div>,
    portalContainer,
  );
}
