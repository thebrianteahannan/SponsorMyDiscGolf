import type { Hole, Point } from "./holes";
import type { ThrowSettings, Wind } from "./physics";
import type { PlayerSkill } from "./skills";
import { recommendLine } from "./recommendLine";
import type { ThrowHandler } from "./shortGame";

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
  handler.lineUp = (mode) => {
    if (settings.needsDisc) return;
    showPreview();
    if (mode === "manual") {
      change({ linedUp: true });
      setMessage("Line up your throw, then go back to the disc to throw.");
    } else {
      const recommended = recommendLine(hole, lie, settings, wind, skill);
      change({ ...recommended, linedUp: true });
      setMessage("Recommended line set. Adjust it if you like, then go back to the disc to throw.");
    }
  };
  return handler;
}
