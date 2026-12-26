export const FACIAL_HAIR = {
  none: "None",
  stubble: "Stubble",
  mustache: "Mustache",
  goatee: "Goatee",
  beard: "Short beard",
  full: "Full beard",
  handlebar: "Handlebar mustache",
} as const;

export type Avatar = {
  skin: string;
  hair: string;
  hairStyle: "short" | "long" | "curly" | "ponytail" | "bald";
  facialHair: keyof typeof FACIAL_HAIR;
  bangs: boolean;
  shirt: string;
  pants: string;
  shoes: string;
  hat: "none" | "cap" | "beanie" | "sunhat";
  hatColor: string;
  glasses: boolean;
  lower: "shorts" | "pants";
  build: "slim" | "average" | "broad";
};

export const DEFAULT_AVATAR: Avatar = {
  skin: "#d9a47c",
  hair: "#3b281d",
  hairStyle: "short",
  facialHair: "none",
  bangs: true,
  shirt: "#3dff6e",
  pants: "#26364d",
  shoes: "#f4f1ea",
  hat: "cap",
  hatColor: "#1f2937",
  glasses: false,
  lower: "shorts",
  build: "average",
};

export function parseAvatar(value: unknown): Avatar | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const color = (c: unknown): c is string => typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c);
  if (![v.skin, v.hair, v.shirt, v.pants, v.shoes, v.hatColor].every(color)) return null;
  if (!["short", "long", "curly", "ponytail", "bald"].includes(String(v.hairStyle))) return null;
  if (!["none", "cap", "beanie", "sunhat"].includes(String(v.hat))) return null;
  if (!["shorts", "pants"].includes(String(v.lower))) return null;
  if (!["slim", "average", "broad"].includes(String(v.build))) return null;
  if (typeof v.glasses !== "boolean") return null;
  // Avatars saved before facial hair was added have no facial hair.
  const facialHair = v.facialHair === undefined ? "none" : v.facialHair;
  if (typeof facialHair !== "string" || !Object.prototype.hasOwnProperty.call(FACIAL_HAIR, facialHair)) return null;
  const bangs = v.bangs === undefined ? true : v.bangs;
  if (typeof bangs !== "boolean") return null;
  return {
    bangs,
    facialHair: facialHair as Avatar["facialHair"],
    skin: v.skin as string,
    hair: v.hair as string,
    hairStyle: v.hairStyle as Avatar["hairStyle"],
    shirt: v.shirt as string,
    pants: v.pants as string,
    shoes: v.shoes as string,
    hat: v.hat as Avatar["hat"],
    hatColor: v.hatColor as string,
    glasses: v.glasses,
    lower: v.lower as Avatar["lower"],
    build: v.build as Avatar["build"],
  };
}

export function randomAvatar(): Avatar {
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];
  const colors = ["#e63946", "#f4a261", "#ffd23f", "#3dff6e", "#2a9d8f", "#3b82f6", "#8b5cf6", "#ec4899", "#f4f1ea", "#1f2937"];
  return {
    skin: pick(["#f6d7bd", "#e8bc96", "#d9a47c", "#b97d55", "#8d5524", "#5c3a24"]),
    hair: pick(["#171717", "#3b281d", "#8a5a32", "#d6b36a", "#a33d24", "#b8b8b8"]),
    hairStyle: pick(["short", "long", "curly", "ponytail", "bald"] as const),
    facialHair: pick(Object.keys(FACIAL_HAIR) as Array<Avatar["facialHair"]>),
    bangs: Math.random() < 0.5,
    shirt: pick(colors),
    pants: pick(["#26364d", "#1f2937", "#6b6255", "#4b5563", "#365943"]),
    shoes: pick(["#f4f1ea", "#1f2937", "#e63946", "#3b82f6"]),
    hat: pick(["none", "cap", "beanie", "sunhat"] as const),
    hatColor: pick(colors),
    glasses: Math.random() < 0.35,
    lower: pick(["shorts", "pants"] as const),
    build: pick(["slim", "average", "broad"] as const),
  };
}
