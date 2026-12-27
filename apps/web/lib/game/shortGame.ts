import { basketOf, clamp, distance, type Hole, type Point } from "./holes";
import { DISCS, type ThrowSettings, type ThrowStyle } from "./physics";
import { canChoosePutt } from "./upshots";
import { isPutting } from "./puttingFlight";
import { intentionalRoller } from "./rollers";
import type { PlayerSkill } from "./skills";

export const SHORT_GAME = [
  { value: "short", label: "Short throw" },
  { value: "long", label: "Long putt" },
  { value: "jump", label: "Jump putt" },
  { value: "step", label: "Step putt" },
] as const;

export type ShortGameType = (typeof SHORT_GAME)[number]["value"];
export const THROW_TYPES = [
  { value: "air", label: "Air throw" },
  { value: "roller", label: "Roller" },
  { value: "skip", label: "Skip throw" },
] as const;

export type ThrowType = (typeof THROW_TYPES)[number]["value"];
export type ThrowHandler = (() => void) & {
  select?: (type: ShortGameType) => void;
  selected?: ShortGameType;
  putting?: boolean;
  style?: ThrowStyle;
  throwType?: ThrowType;
  selectStyle?: (style: ThrowStyle) => void;
  selectType?: (type: ThrowType) => void;
  discSettings?: Pick<ThrowSettings, "discId" | "stability" | "needsDisc"> & { color?: string };
  selectDisc?: (patch: Partial<Pick<ThrowSettings, "discId" | "stability">>) => void;
  skill?: PlayerSkill;
  linedUp?: boolean;
  lineUp?: (mode: "manual" | "recommended") => void;
  guide?: import("./lineUp").ThrowGuide;
};

export function shortGameSettings(hole: Hole, lie: Point, settings: ThrowSettings, type: ShortGameType): ThrowSettings {
  const d = distance(lie, basketOf(hole));
  const current = DISCS.find((disc) => disc.id === settings.discId)?.type;
  const short = type === "short";
  const suitable = current === "Putter" || current === "Approach" || (short && current === "Midrange");
  return {
    ...settings,
    puttType: type,
    throwType: undefined,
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
  skill?: PlayerSkill,
): ThrowHandler {
  const remaining = distance(lie, basketOf(hole));
  const putting = isPutting(remaining, settings, DISCS.find((d) => d.id === settings.discId)?.type);
  const handler: ThrowHandler = Object.assign(throwDisc, {
    putting,
    style: settings.style,
    skill,
    discSettings: { discId: settings.discId, stability: settings.stability, color: settings.dye?.base, needsDisc: settings.needsDisc },
    selectDisc(patch: Partial<Pick<ThrowSettings, "discId" | "stability">>) {
      change(patch);
    },
    throwType: settings.throwType ?? (intentionalRoller(settings) ? "roller" : "air"),
    selectStyle(style: ThrowStyle) {
      change({ style });
    },
    selectType(type: ThrowType) {
      if (settings.throwType === type) return;
      const close = remaining <= 60;
      let velocity = settings.velocity;
      if (type === "roller") {
        velocity = close ? Math.round(clamp(10 + remaining * 0.5, 15, 40)) : Math.max(20, velocity);
      } else if (type === "skip" && close) {
        velocity = Math.round(clamp(8 + remaining * 0.5, 10, 45));
      } else if (type === "air" && close && (settings.throwType === "roller" || settings.throwType === "skip")) {
        velocity = Math.round(clamp(12 + remaining * 0.65, 10, 50));
      }
      const patch: Partial<ThrowSettings> = type === "roller"
        ? { launch: -8, hyzer: 40, nose: 0 }
        : type === "skip"
          ? { launch: 2, hyzer: -10, nose: 0 }
          : { launch: 8, hyzer: -5, nose: 2 };
      // Keep a lined-up putt intact when choosing a normal air throw.
      if (type === "air" && putting && !settings.throwType) {
        change({ throwType: "air" });
      } else {
        change({ ...patch, velocity, throwType: type, puttType: undefined });
      }
      setMessage(`${THROW_TYPES.find((o) => o.value === type)!.label} selected. ${canChoosePutt(remaining) || remaining <= 10 ? "Choose a putting option or continue to lining up." : "Line up your throw manually or get a recommended line."}`);
    },
  });
  if (!canChoosePutt(remaining)) return handler;
  return Object.assign(handler, {
    selected: settings.puttType,
    select(type: ShortGameType) {
      const next = shortGameSettings(hole, lie, settings, type);
      change(settings.needsDisc ? { ...next, discId: settings.discId, needsDisc: true } : next);
      setMessage(`${SHORT_GAME.find((o) => o.value === type)!.label} selected. Line up your throw manually or get a recommended line.`);
    },
  });
}
