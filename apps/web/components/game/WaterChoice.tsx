"use client";

import type { Dispatch, SetStateAction } from "react";
import { basketOf, distance, inWater, teeOf, type Hole, type Point } from "@/lib/game/holes";
import { solvePutt, type Simulation, type ThrowSettings, type Wind } from "@/lib/game/physics";

export type WaterDecision = { edge: Point; previous: Point };
export const WATER_MESSAGE = "Water hazard. One penalty stroke; choose where to throw next.";

export function waterDecision(hole: Hole, sim: Simulation, previous: Point): WaterDecision {
  const wet = (p: Point) => hole.water.some((w) => inWater(p, w));
  const frames: Point[] = sim.frames.length ? sim.frames : [previous, sim.rest];
  let i = frames.length - 1;
  while (i > 0 && wet(frames[i - 1])) i--;
  if (i <= 0) return { edge: { ...previous }, previous: { ...previous } };

  const dry = frames[i - 1];
  const inside = frames[i];
  const at = (t: number): Point => ({
    x: dry.x + (inside.x - dry.x) * t,
    z: dry.z + (inside.z - dry.z) * t,
  });
  let low = 0;
  let high = 1;
  for (let n = 0; n < 20; n++) {
    const mid = (low + high) / 2;
    if (wet(at(mid))) high = mid;
    else low = mid;
  }
  // Keep the next lie just on the dry side of the water's edge.
  const length = distance(dry, inside);
  const edge = length > 0 ? at(Math.max(0, low - 0.15 / length)) : { x: dry.x, z: dry.z };
  return { edge, previous: { ...previous } };
}

type WaterRound = {
  lie: Point;
  water?: WaterDecision;
  history: string[];
  wind: Wind;
};

export default function WaterChoice<R extends WaterRound>({
  hole, round, setRound, setSettings, setMessage, aimAt,
}: {
  hole: Hole;
  round: R;
  setRound: Dispatch<SetStateAction<R>>;
  setSettings: Dispatch<SetStateAction<ThrowSettings>>;
  setMessage: (message: string) => void;
  aimAt: (hole: Hole, lie: Point) => number;
}) {
  const decision = round.water;
  if (!decision) return null;
  const fromTee = distance(decision.previous, teeOf(hole)) < 0.1;
  function onChoose(lie: Point, returned: boolean) {
    const text = returned
      ? "Water hazard. One penalty stroke; throwing from your previous lie."
      : "Water hazard. One penalty stroke; throwing from where the disc entered the water.";
    setRound((r) => ({
      ...r,
      lie: { ...lie },
      water: undefined,
      history: [...r.history.slice(0, -1), (r.history[r.history.length - 1] ?? "").replace(WATER_MESSAGE, text)],
    }));
    setMessage(text);
    if (distance(lie, basketOf(hole)) <= 10) {
      setSettings((s) => solvePutt(hole, lie, { ...s, puttType: undefined }, round.wind));
    } else {
      setSettings((s) => ({ ...s, aim: aimAt(hole, lie), puttType: undefined, ...(s.throwType === "roller" || s.throwType === "skip" ? { throwType: undefined, launch: 8, hyzer: -5, nose: 2 } : {}) }));
    }
  }
  return (
    <div data-game="result" role="dialog" aria-label="Water hazard" className="absolute inset-x-3 bottom-3 z-30 max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border border-neon/50 bg-desk/95 p-4 text-center sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:w-96 sm:-translate-x-1/2">
      <h2 className="font-display text-2xl text-ink">Water hazard</h2>
      <p className="mt-1 text-sm text-muted">Choose where to throw next. One penalty stroke has been added.</p>
      <div className="mt-3 flex flex-col gap-2">
        <button type="button" onClick={() => onChoose(decision.edge, false)} className="rounded-full bg-neon px-5 py-2 font-semibold text-desk">
          Throw from where it entered the water
        </button>
        <button type="button" onClick={() => onChoose(decision.previous, true)} className="rounded-full border border-neon px-5 py-2 font-semibold text-neon">
          {fromTee ? "Re-tee" : "Throw from previous lie"}
        </button>
      </div>
    </div>
  );
}
