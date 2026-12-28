"use client";

import { useEffect, useRef } from "react";
import { BASKET_SCALE, FT, basketOf, distance, headingTo, type Hole, type Point } from "@/lib/game/holes";
import { DISCS, type Simulation, type ThrowSettings } from "@/lib/game/physics";
import { realisticPutt } from "@/lib/game/puttingFlight";
import type { GameScene } from "./gameScene";
import { terrainHeight } from "@/lib/game/terrain";
import { basketLift } from "@/lib/game/raisedBasket";

export default function useGimme({
  hole, lie, strokes, finished, flying, settings, sceneRef, flyingRef, setSettings, setFlying, setMessage, complete,
}: {
  hole: Hole;
  lie: Point;
  strokes: number;
  finished: boolean;
  flying: boolean;
  settings: ThrowSettings;
  sceneRef: { current: GameScene | null };
  flyingRef: { current: boolean };
  setSettings: (settings: ThrowSettings) => void;
  setFlying: (flying: boolean) => void;
  setMessage: (message: string) => void;
  complete: (sim: Simulation) => void;
}) {
  const latest = useRef({ settings, complete, setSettings, setFlying, setMessage });
  useEffect(() => {
    latest.current = { settings, complete, setSettings, setFlying, setMessage };
  });
  const prepared = useRef<Point | null>(null);

  useEffect(() => {
    const basket = basketOf(hole);
    const d = distance(lie, basket);
    if (finished || flying || strokes === 0 || d > 5 * FT + 0.0001) {
      prepared.current = null;
      return;
    }
    const current = latest.current;
    const putt: ThrowSettings = {
      ...current.settings,
      discId: "putter",
      needsDisc: false,
      aim: headingTo(lie, basket) * 180 / Math.PI,
      launch: 0,
      hyzer: 0,
      nose: 2,
      velocity: 10,
      spin: 70,
      style: "backhand",
      puttType: undefined,
      throwType: undefined,
    };
    if (prepared.current !== lie) {
      prepared.current = lie;
      current.setSettings(putt);
      current.setMessage("Gimme — putting out automatically.");
    }
    const timer = window.setTimeout(() => {
      if (flyingRef.current) return;
      const now = latest.current;
      const heading = headingTo(lie, basket);
      const frame = (p: Point, y: number) => ({ x: p.x, y: y + terrainHeight(hole, p), z: p.z, bank: 0, nose: 0, heading });
      const sim = realisticPutt(hole, lie, putt, {
        frames: [frame(lie, 1.5), frame(basket, 0.72 * BASKET_SCALE + basketLift(hole))],
        dt: 1 / 30,
        outcome: "holed",
        rest: { ...basket },
        next: { ...basket },
        treeHits: 0,
        carried: d,
        message: "Gimme — the disc is in the basket!",
      });
      flyingRef.current = true;
      now.setFlying(true);
      if (sceneRef.current) {
        sceneRef.current.play(sim, DISCS.find((disc) => disc.id === "putter")!.color, () => now.complete(sim));
      } else {
        now.complete(sim);
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [hole, lie, strokes, finished, flying, sceneRef, flyingRef]);
}
