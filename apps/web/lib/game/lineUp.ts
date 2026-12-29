import type { Hole, Point } from "./holes";
import { solvePutt, type ThrowSettings, type Wind } from "./physics";
import type { PlayerSkill } from "./skills";
import { recommendLine } from "./recommendLine";
import type { ThrowHandler } from "./shortGame";
import { recommendDisc, type DiscRecommendation } from "./recommendDisc";
import { FT, basketOf, distance, teeOf } from "./holes";
import { recommendThrowType, type ThrowTypeRecommendation } from "./recommendThrowType";
import { completeThrow } from "./throwPlan";
import { canChoosePutt } from "./upshots";
import { directLongPutt } from "./directLongPutt";
import { clearQuickThrow } from "./clearThrow";

export type ThrowGuide = {
  hole: Hole;
  lie: Point;
  wind: Wind;
  settings: ThrowSettings;
  remaining: number;
  onTee: boolean;
  recommend: () => DiscRecommendation;
  recommendType: () => ThrowTypeRecommendation;
  change: (patch: Partial<ThrowSettings>) => void;
  preparePutt: (stance: NonNullable<ThrowSettings["puttingStance"]>, release: NonNullable<ThrowSettings["puttingRelease"]>) => void;
  quickThrow: () => ThrowSettings;
  prepareLongPutt: (type: "long" | "jump" | "step") => void;
};

export function updateThrowSettings(s: ThrowSettings, patch: Partial<ThrowSettings>): ThrowSettings {
  const next = { ...s, ...patch, ...(patch.discId !== undefined ? { needsDisc: patch.needsDisc ?? false } : {}) };
  const changed = (["discId", "stability", "style", "throwType", "puttType"] as const)
    .some((key) => key in patch && patch[key] !== s[key]);
  if (changed && patch.linedUp === undefined) next.linedUp = false;
  return next;
}

export function withLineUp(
  handler: ThrowHandler,
  options: {
    hole: Hole;
    lie: Point;
    settings: ThrowSettings;
    wind: Wind;
    skill: PlayerSkill;
    change: (patch: Partial<ThrowSettings>) => void;
    setMessage: (message: string) => void;
    showPreview: () => void;
  },
): ThrowHandler {
  const { hole, lie, settings, wind, skill, change, setMessage, showPreview } = options;
  handler.linedUp = Boolean(settings.linedUp);
  handler.guide = {
    hole, lie, wind, settings,
    remaining: distance(lie, basketOf(hole)),
    onTee: distance(lie, teeOf(hole)) < 0.1,
    recommend: () => recommendDisc(hole, lie, settings, wind, skill),
    recommendType: () => recommendThrowType(hole, lie, settings, wind, skill),
    change,
    quickThrow: () => {
      showPreview();
      let next: ThrowSettings;
      const remaining = distance(lie, basketOf(hole));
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
      if (remaining > 10) next = clearQuickThrow(hole, lie, next, wind, skill);
      change(next);
      return next;
    },
    prepareLongPutt: (type) => {
      if (!canChoosePutt(distance(lie, basketOf(hole)))) return;
      showPreview();
      change(directLongPutt(hole, lie, settings, type));
      setMessage("Putt ready.");
    },
    preparePutt: (stance, release) => {
      showPreview();
      const putt = solvePutt(hole, lie, { ...settings, style: "backhand", puttingStance: stance, puttingRelease: release }, wind);
      change({
        ...putt,
        discId: "putter",
        needsDisc: false,
        puttType: undefined,
        throwType: undefined,
        linedUp: true,
      });
      setMessage("Putt ready.");
    },
  };
  handler.lineUp = (mode) => {
    if (settings.needsDisc) return;
    showPreview();
    if (mode === "manual") {
      change({ linedUp: true });
      setMessage("Adjust your line. The throw option will appear when the line is steady.");
    } else {
      const recommended = recommendLine(hole, lie, settings, wind, skill);
      change({
        ...recommended,
        launch: settings.launch,
        hyzer: settings.hyzer,
        nose: settings.nose,
        velocity: settings.velocity,
        linedUp: true,
      });
      setMessage("Recommended line set. Adjust it if you like, or throw.");
    }
  };
  return handler;
}
