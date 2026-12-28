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
  shirtStyle: "dryfit" | "polo";
  sleeves: "short" | "long";
  pants: string;
  shoes: string;
  hat: "none" | "cap" | "beanie" | "sunhat";
  hatColor: string;
  glasses: boolean;
  lower: "shorts" | "pants";
  build: "slim" | "average" | "broad";
  /** Height in inches. */
  height: number;
  /** Body width relative to average. */
  width: number;
  /** Lettering on the shirt, taken from the player's profile. */
  shirtName?: string;
  shirtSponsor?: string;
  sandbagSponsor?: string;
  retrieverSponsor?: string;
};

export type ShirtPrint = { shirtName: string; shirtSponsor: string; sandbagSponsor?: string; retrieverSponsor?: string };

export function shirtPrintFor(profile?: { name?: string; sponsorshipInterests?: readonly string[]; shirtSponsor?: string; sandbagSponsor?: string; retrieverSponsor?: string } | null): ShirtPrint {
  const sponsor = profile?.sponsorshipInterests?.includes("shirts") && typeof profile.shirtSponsor === "string"
    ? profile.shirtSponsor.trim().slice(0, 40)
    : "";
  const sandbagSponsor = profile?.sponsorshipInterests?.includes("sandbags") && typeof profile.sandbagSponsor === "string"
    ? profile.sandbagSponsor.trim().slice(0, 40)
    : "";
  const retrieverSponsor = profile?.sponsorshipInterests?.includes("retrievers") && typeof profile.retrieverSponsor === "string"
    ? profile.retrieverSponsor.trim().slice(0, 40)
    : "";
  return { shirtName: profile?.name?.trim() ?? "", shirtSponsor: sponsor, sandbagSponsor, retrieverSponsor };
}

export function withShirtPrint(avatar: Avatar | null | undefined, print: ShirtPrint): Avatar | null {
  if (!print.shirtName && !print.shirtSponsor && !print.sandbagSponsor && !print.retrieverSponsor) return avatar ?? null;
  return { ...(avatar ?? DEFAULT_AVATAR), ...print };
}

export const HEIGHT_RANGE = { min: 54, max: 82, default: 69 };
export const WIDTH_RANGE = { min: 0.75, max: 1.4, default: 1 };
const BUILD_WIDTH = { slim: 0.86, average: 1, broad: 1.18 };

export function buildForWidth(width: number): Avatar["build"] {
  return width < 0.93 ? "slim" : width > 1.09 ? "broad" : "average";
}

export function formatHeight(inches: number) {
  return `${Math.floor(inches / 12)}′ ${inches % 12}″`;
}

export const DEFAULT_AVATAR: Avatar = {
  skin: "#d9a47c",
  hair: "#3b281d",
  hairStyle: "short",
  facialHair: "none",
  bangs: true,
  shirt: "#3dff6e",
  shirtStyle: "dryfit",
  sleeves: "short",
  pants: "#26364d",
  shoes: "#f4f1ea",
  hat: "cap",
  hatColor: "#1f2937",
  glasses: false,
  lower: "shorts",
  build: "average",
  height: HEIGHT_RANGE.default,
  width: WIDTH_RANGE.default,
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
  // Avatars saved before height and width were added keep their original shape.
  const height = v.height === undefined ? HEIGHT_RANGE.default : v.height;
  const width = v.width === undefined ? BUILD_WIDTH[v.build as Avatar["build"]] : v.width;
  if (typeof height !== "number" || !(height >= HEIGHT_RANGE.min && height <= HEIGHT_RANGE.max)) return null;
  if (typeof width !== "number" || !(width >= WIDTH_RANGE.min && width <= WIDTH_RANGE.max)) return null;
  const shirtStyle = v.shirtStyle === undefined ? "dryfit" : v.shirtStyle;
  const sleeves = v.sleeves === undefined ? "short" : v.sleeves;
  if (shirtStyle !== "dryfit" && shirtStyle !== "polo") return null;
  if (sleeves !== "short" && sleeves !== "long") return null;
  return {
    shirtStyle,
    sleeves,
    height: Math.round(height),
    width,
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
  const width = Math.round((0.85 + Math.random() * 0.35) * 100) / 100;
  return {
    skin: pick(["#f6d7bd", "#e8bc96", "#d9a47c", "#b97d55", "#8d5524", "#5c3a24"]),
    hair: pick(["#171717", "#3b281d", "#8a5a32", "#d6b36a", "#a33d24", "#b8b8b8"]),
    hairStyle: pick(["short", "long", "curly", "ponytail", "bald"] as const),
    facialHair: pick(Object.keys(FACIAL_HAIR) as Array<Avatar["facialHair"]>),
    bangs: Math.random() < 0.5,
    shirt: pick(colors),
    shirtStyle: pick(["dryfit", "polo"] as const),
    sleeves: Math.random() < 0.3 ? "long" : "short",
    pants: pick(["#26364d", "#1f2937", "#6b6255", "#4b5563", "#365943"]),
    shoes: pick(["#f4f1ea", "#1f2937", "#e63946", "#3b82f6"]),
    hat: pick(["none", "cap", "beanie", "sunhat"] as const),
    hatColor: pick(colors),
    glasses: Math.random() < 0.35,
    lower: pick(["shorts", "pants"] as const),
    build: buildForWidth(width),
    height: 62 + Math.floor(Math.random() * 15),
    width,
  };
}
