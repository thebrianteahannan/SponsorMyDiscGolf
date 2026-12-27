"use client";

import { useCallback, useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from "react";
import { resetThrowSettings } from "@/lib/game/autoDisc";
import { teeOf, type Hole, type Point } from "@/lib/game/holes";
import type { ThrowSettings, Wind } from "@/lib/game/physics";
import type { PlayerSkill } from "@/lib/game/skills";

export default function useAutoDisc({
  hole, round, skills, setSettings, aimAt, canvasRef,
}: {
  hole: Hole;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  round: { strokes: number; wind: Wind };
  skills: { loading: boolean; skill: PlayerSkill };
  setSettings: Dispatch<SetStateAction<ThrowSettings>>;
  aimAt: (hole: Hole, lie: Point) => number;
}) {
  const initialized = useRef(false);
  const openingWind = useRef(round.wind);
  const { loading, skill } = skills;
  const { strokes, wind } = round;
  const pending = useRef(false);
  const timer = useRef(0);

  const schedule = useCallback(() => {
    window.clearTimeout(timer.current);
    const attempt = () => {
      if (!pending.current) return;
      const canvas = canvasRef.current;
      if (canvas && canvas.clientWidth && canvas.clientHeight) {
        const event = new CustomEvent("smdg:show-throw-menu", { bubbles: true, cancelable: true });
        canvas.dispatchEvent(event);
        if (event.defaultPrevented) {
          pending.current = false;
          return;
        }
      }
      timer.current = window.setTimeout(attempt, 100);
    };
    timer.current = window.setTimeout(attempt, 100);
  }, [canvasRef]);

  const openSelection = useCallback(() => {
    pending.current = true;
    schedule();
  }, [schedule]);

  useEffect(() => {
    if (pending.current) schedule();
    return () => window.clearTimeout(timer.current);
  }, [schedule]);

  useEffect(() => {
    if (strokes !== 0) {
      pending.current = false;
      window.clearTimeout(timer.current);
    }
  }, [strokes]);

  useEffect(() => {
    if (loading || initialized.current) return;
    if (strokes === 0 && wind === openingWind.current) return;
    initialized.current = true;
    if (strokes !== 0) return;
    setSettings((s) => resetThrowSettings(hole, teeOf(hole), s, wind, skill, aimAt(hole, teeOf(hole))));
    openSelection();
  }, [hole, strokes, wind, loading, skill, setSettings, aimAt, openSelection]);

  return openSelection;
}
