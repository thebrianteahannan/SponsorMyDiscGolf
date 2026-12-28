import { parseAvatar, type Avatar } from "./avatar";
import type { StraddleChoice } from "./straddle";
import { parseSpinDye } from "../spinDye";
import { parseHole, type Hole } from "./holes";
import { parseStrike, type Strike, type StrikeTarget } from "./lightning";
import { parseAnimalHit, type AnimalHit, type AnimalKind } from "./animals";
import { DISCS, flightFor, flightLabel, type ThrowSettings, type Wind } from "./physics";

export type AceReplay = {
  hole: Hole;
  settings: ThrowSettings;
  wind: Wind;
  avatar: Avatar | null;
  lightning?: Strike;
  animal?: AnimalHit;
};

function parseSkillResult(value: unknown): ThrowSettings["skillResult"] | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.make !== "boolean" || typeof v.miss !== "number" || typeof v.angle !== "number") return null;
  if (!Number.isFinite(v.miss) || !Number.isFinite(v.angle) || v.miss < 0 || v.miss > 100) return null;
  return { make: v.make, miss: v.miss, angle: v.angle };
}

export function parseAceReplay(value: unknown): AceReplay | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const hole = parseHole(v.hole);
  if (!hole || !v.settings || typeof v.settings !== "object" || !v.wind || typeof v.wind !== "object") return null;
  const s = v.settings as Record<string, unknown>;
  const w = v.wind as Record<string, unknown>;
  const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
  if (typeof s.discId !== "string" || !DISCS.some((d) => d.id === s.discId)) return null;
  if (s.stability !== "understable" && s.stability !== "stock" && s.stability !== "overstable") return null;
  if (s.style !== "backhand" && s.style !== "forehand") return null;
  if (![s.aim, s.launch, s.hyzer, s.nose, s.velocity, s.spin, w.x, w.z].every(finite)) return null;
  return {
    hole,
    settings: {
      discId: s.discId,
      stability: s.stability,
      style: s.style,
      ...(s.puttType === "short" || s.puttType === "long" || s.puttType === "jump" || s.puttType === "step" ? { puttType: s.puttType } : {}),
      ...(s.throwType === "air" || s.throwType === "roller" || s.throwType === "skip" ? { throwType: s.throwType } : {}),
      ...(s.puttingStance === "stagger" || s.puttingStance === "straddle" || s.puttingStance === "turbo" ? { puttingStance: s.puttingStance } : {}),
      ...(s.puttingRelease === "push" || s.puttingRelease === "spin" ? { puttingRelease: s.puttingRelease } : {}),
      ...(parseSpinDye(s.dye) ? { dye: parseSpinDye(s.dye)! } : {}),
      ...(parseSkillResult(s.skillResult) ? { skillResult: parseSkillResult(s.skillResult)! } : {}),
      ...(finite(s.flightScale) && (s.flightScale as number) > 0 && (s.flightScale as number) <= 10 ? { flightScale: s.flightScale as number } : {}),
      ...(s.straddle && typeof s.straddle === "object" && [-1, 1].includes((s.straddle as StraddleChoice).side) &&
        finite((s.straddle as StraddleChoice).x) && finite((s.straddle as StraddleChoice).z) &&
        ((s.straddle as StraddleChoice).aim === undefined || finite((s.straddle as StraddleChoice).aim))
        ? { straddle: {
            side: (s.straddle as StraddleChoice).side,
            x: (s.straddle as StraddleChoice).x,
            z: (s.straddle as StraddleChoice).z,
            ...((s.straddle as StraddleChoice).aim !== undefined ? { aim: (s.straddle as StraddleChoice).aim } : {}),
          } } : {}),
      aim: s.aim as number,
      launch: s.launch as number,
      hyzer: s.hyzer as number,
      nose: s.nose as number,
      velocity: s.velocity as number,
      spin: s.spin as number,
    },
    wind: { x: w.x as number, z: w.z as number },
    avatar: parseAvatar(v.avatar),
    ...(parseStrike(v.lightning) ? { lightning: parseStrike(v.lightning)! } : {}),
    ...(parseAnimalHit(v.animal) ? { animal: parseAnimalHit(v.animal)! } : {}),
  };
}

export type Ace = {
  replay?: AceReplay;
  hasReplay?: boolean;
  id: string;
  holeId: string;
  holeName: string;
  distance: number;
  par: number;
  disc: string;
  createdAt: string;
  lightning?: StrikeTarget;
  animal?: AnimalKind;
};

export function parseAce(value: unknown): Ace | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || !/^[a-zA-Z0-9-]{1,150}$/.test(v.id)) return null;
  if (typeof v.holeId !== "string" || !v.holeId || v.holeId.length > 200) return null;
  if (typeof v.holeName !== "string" || !v.holeName.trim() || v.holeName.length > 300) return null;
  if (typeof v.distance !== "number" || !Number.isFinite(v.distance) || v.distance < 0 || v.distance > 100000) return null;
  if (typeof v.par !== "number" || !Number.isInteger(v.par) || v.par < 2 || v.par > 6) return null;
  if (typeof v.disc !== "string" || v.disc.length > 100) return null;
  if (typeof v.createdAt !== "string" || !Number.isFinite(Date.parse(v.createdAt))) return null;
  const replay = v.replay === undefined ? null : parseAceReplay(v.replay);
  if (v.replay !== undefined && !replay) return null;
  return {
    ...(replay ? { replay } : {}),
    id: v.id,
    holeId: v.holeId,
    holeName: v.holeName.trim(),
    distance: Math.round(v.distance),
    par: v.par,
    disc: v.disc,
    createdAt: new Date(v.createdAt).toISOString(),
    ...(v.lightning === "disc" || v.lightning === "player" ? { lightning: v.lightning } : {}),
    ...(v.animal === "bird" || v.animal === "squirrel" ? { animal: v.animal } : {}),
  };
}

export function aceDisc(discId: string, stability: "understable" | "stock" | "overstable") {
  const disc = DISCS.find((d) => d.id === discId) ?? DISCS[0];
  return `${disc.type} ${flightLabel(flightFor(disc, stability))}`;
}
