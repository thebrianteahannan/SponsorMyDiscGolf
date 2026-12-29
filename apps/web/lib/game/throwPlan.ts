import type { Hole, Point } from "./holes";
import { recommendDisc, type DiscRecommendation } from "./recommendDisc";
import { recommendLine } from "./recommendLine";
import type { ThrowSettings, ThrowStyle, Wind } from "./physics";
import type { PlayerSkill } from "./skills";

export type LineKind = "flat" | "low" | "skip" | "high" | "spike";
export type ThrowPick = "backhand" | "forehand" | "roller";

export const LINE_KINDS: { value: LineKind; label: string; detail: string }[] = [
  { value: "flat", label: "Flat", detail: "Normal flight" },
  { value: "low", label: "Low", detail: "Stay under the branches" },
  { value: "skip", label: "Skip", detail: "Skip off the ground" },
  { value: "high", label: "High", detail: "Climb over the gap" },
  { value: "spike", label: "Spike", detail: "High shot that drops in" },
];

export const DEFAULT_POWER = 56.25;

const SHAPES: Record<LineKind, Pick<ThrowSettings, "throwType" | "launch" | "hyzer" | "nose">> = {
  flat: { throwType: "air", launch: 8, hyzer: -5, nose: 2 },
  low: { throwType: "air", launch: 0, hyzer: -3, nose: 0 },
  skip: { throwType: "skip", launch: 2, hyzer: -10, nose: 0 },
  high: { throwType: "air", launch: 16, hyzer: -5, nose: 4 },
  spike: { throwType: "air", launch: 24, hyzer: -20, nose: 2 },
};

export function lineShape(kind: LineKind) {
  return SHAPES[kind];
}

export function rollerShape() {
  return { throwType: "roller" as const, launch: -8, hyzer: 40, nose: 0, style: "backhand" as ThrowStyle };
}

export function inferLine(settings: ThrowSettings): LineKind {
  if (settings.throwType === "skip") return "skip";
  if (settings.launch >= 22) return "spike";
  if (settings.launch >= 14) return "high";
  if (settings.launch <= 1) return "low";
  return "flat";
}

export function shapedSettings(settings: ThrowSettings, pick: ThrowPick, line: LineKind): ThrowSettings {
  if (pick === "roller") return { ...settings, ...rollerShape(), needsDisc: settings.needsDisc };
  return { ...settings, style: pick, ...lineShape(line), puttType: undefined };
}

export function recommendFittingDisc(
  hole: Hole, lie: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill, pick: ThrowPick, line: LineKind,
): DiscRecommendation {
  return recommendDisc(hole, lie, shapedSettings(settings, pick, line), wind, skill);
}

function keptAngle(settings: ThrowSettings, key: "launch" | "hyzer" | "nose", fallback: number) {
  return settings.throwType || settings.launch !== 8 || settings.hyzer !== -5 || settings.nose !== 2 ? settings[key] : fallback;
}

/** Fill anything the player has not chosen, then set a normal line. */
export function completeThrow(
  hole: Hole, lie: Point, settings: ThrowSettings, wind: Wind, skill: PlayerSkill,
): ThrowSettings {
  const roller = settings.throwType === "roller";
  const pick: ThrowPick = roller ? "roller" : settings.style === "forehand" ? "forehand" : "backhand";
  const line = roller ? "flat" : inferLine(settings);
  const shape = roller ? rollerShape() : lineShape(line);
  const chosen = !settings.needsDisc;
  const disc = chosen
    ? { discId: settings.discId, stability: settings.stability }
    : recommendFittingDisc(hole, lie, settings, wind, skill, pick, line);
  const launch = keptAngle(settings, "launch", shape.launch);
  const hyzer = keptAngle(settings, "hyzer", shape.hyzer);
  const nose = keptAngle(settings, "nose", shape.nose);
  const velocity = settings.velocity !== DEFAULT_POWER ? settings.velocity : DEFAULT_POWER;
  const base: ThrowSettings = {
    ...settings,
    discId: disc.discId,
    stability: disc.stability,
    needsDisc: false,
    style: roller || pick !== "forehand" ? "backhand" : "forehand",
    throwType: shape.throwType,
    puttType: undefined,
    launch,
    hyzer,
    nose,
    velocity,
    spin: settings.spin || 75,
  };
  const lined = recommendLine(hole, lie, base, wind, skill);
  return {
    ...lined,
    discId: base.discId,
    stability: base.stability,
    style: base.style,
    throwType: base.throwType,
    launch: base.launch,
    hyzer: base.hyzer,
    nose: base.nose,
    velocity: base.velocity,
    aim: settings.linedUp ? settings.aim : lined.aim,
    needsDisc: false,
    linedUp: true,
  };
}
