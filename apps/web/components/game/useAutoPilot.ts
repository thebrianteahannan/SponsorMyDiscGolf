"use client";

import { useContext, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { clearQuickThrow } from "@/lib/game/clearThrow";
import { directLongPutt } from "@/lib/game/directLongPutt";
import { FT, basketOf, distance, type Hole, type Point } from "@/lib/game/holes";
import { solvePutt, type ThrowSettings, type Wind } from "@/lib/game/physics";
import type { PlayerSkill } from "@/lib/game/skills";
import { completeThrow } from "@/lib/game/throwPlan";
import { resetThrowSettings } from "@/lib/game/autoDisc";
import { AutoPilotContext } from "./autoPilotContext";
import { CourseRoundContext } from "./roundContext";
import { WATER_MESSAGE, type WaterDecision } from "./WaterChoice";

type PilotRound = {
  lie: Point;
  strokes: number;
  finished: boolean;
  wind: Wind;
  history: string[];
  water?: WaterDecision;
  stuck?: unknown;
  marshal?: boolean;
  lightning?: { replay?: unknown };
  animal?: unknown;
};

const KEYS = ["discId", "stability", "style", "throwType", "puttType", "aim", "launch", "hyzer", "nose", "velocity", "spin", "needsDisc", "linedUp"] as const;

function sameThrow(a: ThrowSettings, b: ThrowSettings) {
  return KEYS.every((key) => a[key] === b[key]);
}

export function pilotThrow(hole: Hole, lie: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill): ThrowSettings {
  const remaining = distance(lie, basketOf(hole));
  let next: ThrowSettings;
  if (remaining <= 10) {
    next = {
      ...solvePutt(hole, lie, { ...settings, style: "backhand", puttingStance: "stagger", puttingRelease: "push", straddle: undefined }, wind),
      discId: "putter", needsDisc: false, puttType: undefined, throwType: undefined, linedUp: true,
    };
  } else if (remaining <= 150 * FT) {
    next = directLongPutt(hole, lie, settings, "long");
  } else {
    next = completeThrow(hole, lie, settings, wind, skill);
  }
  return remaining > 10 ? clearQuickThrow(hole, lie, next, wind, skill) : next;
}

export default function useAutoPilot<R extends PilotRound>({
  hole, round, settings, flying, blocked, ready, skill, throwDisc, setRound, setSettings, setMessage, aimAt,
}: {
  hole: Hole;
  round: R;
  settings: ThrowSettings;
  flying: boolean;
  blocked: boolean;
  ready: boolean;
  skill: PlayerSkill;
  throwDisc: () => void;
  setRound: Dispatch<SetStateAction<R>>;
  setSettings: Dispatch<SetStateAction<ThrowSettings>>;
  setMessage: (message: string) => void;
  aimAt: (hole: Hole, lie: Point) => number;
}) {
  const pilot = useContext(AutoPilotContext);
  const course = useContext(CourseRoundContext);
  const pending = useRef<ThrowSettings | null>(null);
  const throwRef = useRef(throwDisc);
  const strokesRef = useRef(round.strokes);
  const courseRef = useRef(course);
  const pilotRef = useRef(pilot);
  const [wait, setWait] = useState(0);
  throwRef.current = throwDisc;
  strokesRef.current = round.strokes;
  courseRef.current = course;
  pilotRef.current = pilot;
  const on = Boolean(pilot?.on);

  useEffect(() => {
    if (!on) {
      pending.current = null;
      return;
    }
    if (flying || !ready) return;

    if (round.animal || round.lightning || round.marshal) {
      const timer = window.setTimeout(() => {
        setRound((current) => ({ ...current, animal: undefined, lightning: undefined, marshal: false }));
      }, 900);
      return () => window.clearTimeout(timer);
    }

    if (round.water) {
      const decision = round.water;
      const timer = window.setTimeout(() => {
        const text = "Water hazard. One penalty stroke; throwing from where the disc entered the water.";
        setRound((current) => ({
          ...current,
          lie: { ...decision.edge },
          water: undefined,
          history: [...current.history.slice(0, -1), (current.history[current.history.length - 1] ?? "").replace(WATER_MESSAGE, text)],
        }));
        setSettings((current) => resetThrowSettings(hole, decision.edge, current, round.wind, skill, aimAt(hole, decision.edge)));
        setMessage(text);
      }, 900);
      return () => window.clearTimeout(timer);
    }

    if (round.finished) {
      const timer = window.setTimeout(() => {
        const current = courseRef.current;
        const last = !current || current.round.index >= current.round.holes.length - 1;
        if (last) pilotRef.current?.setOn(false);
        else current?.next(strokesRef.current);
      }, 1600);
      return () => window.clearTimeout(timer);
    }

    if (document.querySelector("[data-start-course-menu]")) {
      const timer = window.setTimeout(() => setWait((n) => n + 1), 400);
      return () => window.clearTimeout(timer);
    }
    if (blocked) return;
    if (round.strokes > 0 && distance(round.lie, basketOf(hole)) <= 5 * FT) return;

    if (pending.current && sameThrow(settings, pending.current)) {
      pending.current = null;
      const timer = window.setTimeout(() => throwRef.current(), 350);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      const next = pilotThrow(hole, round.lie, settings, round.wind, skill);
      pending.current = next;
      setSettings(next);
      setMessage("Auto-pilot is throwing.");
    }, 650);
    return () => window.clearTimeout(timer);
  }, [on, flying, ready, blocked, hole, round, settings, skill, wait, setRound, setSettings, setMessage, aimAt]);
}
