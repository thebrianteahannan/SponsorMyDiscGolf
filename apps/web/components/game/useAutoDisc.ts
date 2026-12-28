"use client";

import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { resetThrowSettings } from "@/lib/game/autoDisc";
import { teeOf, type Hole, type Point } from "@/lib/game/holes";
import type { ThrowSettings, Wind } from "@/lib/game/physics";
import type { PlayerSkill } from "@/lib/game/skills";

export default function useAutoDisc({
  hole, round, skills, setSettings, aimAt,
}: {
  hole: Hole;
  round: { strokes: number; wind: Wind };
  skills: { loading: boolean; skill: PlayerSkill };
  setSettings: Dispatch<SetStateAction<ThrowSettings>>;
  aimAt: (hole: Hole, lie: Point) => number;
}) {
  const initialized = useRef(false);
  const openingWind = useRef(round.wind);
  const { loading, skill } = skills;
  const { strokes, wind } = round;

  useEffect(() => {
    if (loading || initialized.current) return;
    if (strokes === 0 && wind === openingWind.current) return;
    initialized.current = true;
    if (strokes !== 0) return;
    setSettings((s) => resetThrowSettings(hole, teeOf(hole), s, wind, skill, aimAt(hole, teeOf(hole))));
  }, [hole, strokes, wind, loading, skill, setSettings, aimAt]);
}
