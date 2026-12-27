import { basketOf, clamp, distance, type Hole, type Point } from "./holes";
import { DISCS, type ThrowSettings } from "./physics";
import { canChoosePutt } from "./upshots";
import { isPutting } from "./puttingFlight";

export const SHORT_GAME = [
  { value: "short", label: "Short throw" },
  { value: "long", label: "Long putt" },
  { value: "jump", label: "Jump putt" },
  { value: "step", label: "Step putt" },
] as const;

export type ShortGameType = (typeof SHORT_GAME)[number]["value"];
export type ThrowHandler = (() => void) & {
  select?: (type: ShortGameType) => void;
  selected?: ShortGameType;
  putting?: boolean;
};

export function shortGameSettings(hole: Hole, lie: Point, settings: ThrowSettings, type: ShortGameType): ThrowSettings {
  const d = distance(lie, basketOf(hole));
  const current = DISCS.find((disc) => disc.id === settings.discId)?.type;
  const short = type === "short";
  const suitable = current === "Putter" || current === "Approach" || (short && current === "Midrange");
  return {
    ...settings,
    puttType: type,
    discId: suitable ? settings.discId : short ? "approach" : "putter",
    style: short ? settings.style : "backhand",
    launch: short ? 8 : type === "long" ? 10 : 12,
    hyzer: short ? -5 : 0,
    nose: 2,
    velocity: Math.round(clamp(12 + d * 0.65, 15, 50)),
    spin: short ? 75 : 85,
  };
}

export function throwHandler(
  throwDisc: () => void,
  hole: Hole,
  lie: Point,
  settings: ThrowSettings,
  change: (patch: Partial<ThrowSettings>) => void,
  setMessage: (message: string) => void,
): ThrowHandler {
  const remaining = distance(lie, basketOf(hole));
  const putting = isPutting(remaining, settings, DISCS.find((d) => d.id === settings.discId)?.type);
  if (!canChoosePutt(remaining)) return Object.assign(throwDisc, { putting });
  return Object.assign(throwDisc, {
    putting,
    selected: settings.puttType,
    select(type: ShortGameType) {
      change(shortGameSettings(hole, lie, settings, type));
      setMessage(`${SHORT_GAME.find((o) => o.value === type)!.label} selected. Adjust the settings or throw.`);
    },
  });
}
