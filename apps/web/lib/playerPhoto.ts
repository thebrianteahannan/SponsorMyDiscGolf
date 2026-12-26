import type { SocialLinks } from "@/lib/types";

export type PhotoNetwork = "facebook" | "instagram" | "youtube" | "tiktok";

export type PhotoChoice = {
  source: "social" | "manual";
  photoUrl: string;
  network?: PhotoNetwork;
  socialUrl?: string;
  confirmedBy?: string;
};

export function isPdgaPhoto(value?: string | null): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") &&
      (url.hostname === "pdga.com" || url.hostname.endsWith(".pdga.com"));
  } catch {
    return false;
  }
}

export function sameSocial(a?: string, b?: string) {
  const normalize = (value?: string) => {
    const raw = value?.trim() ?? "";
    if (!raw) return "";
    try {
      const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      return `${url.hostname.toLowerCase().replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "").toLowerCase()}${url.search}`;
    } catch {
      return raw.toLowerCase();
    }
  };
  return Boolean(normalize(a)) && normalize(a) === normalize(b);
}

export function validPhotoChoice(
  choice: PhotoChoice | null | undefined,
  socials: Partial<SocialLinks> | null | undefined,
  userId?: string | null,
): PhotoChoice | undefined {
  if (!choice || !userId || typeof choice.photoUrl !== "string" || !/^https?:\/\//i.test(choice.photoUrl)) return undefined;
  if (choice.source === "manual") return { source: "manual", photoUrl: choice.photoUrl, confirmedBy: userId };
  if (
    choice.source === "social" &&
    choice.network &&
    ["facebook", "instagram", "youtube", "tiktok"].includes(choice.network) &&
    sameSocial(choice.socialUrl, socials?.[choice.network])
  ) {
    return {
      source: "social",
      photoUrl: choice.photoUrl,
      network: choice.network,
      socialUrl: choice.socialUrl,
      confirmedBy: userId,
    };
  }
  return undefined;
}

export function safePlayerPhoto(player: {
  photoUrl?: string | null;
  photoChoice?: PhotoChoice | null;
  socials?: Partial<SocialLinks> | null;
  userId?: string | null;
}) {
  if (isPdgaPhoto(player.photoUrl)) return player.photoUrl;
  return validPhotoChoice(player.photoChoice, player.socials, player.userId)?.photoUrl ?? "";
}

export function preferredPhoto(incoming?: string | null, current?: string | null) {
  if (isPdgaPhoto(incoming)) return incoming;
  if (isPdgaPhoto(current)) return current;
  return incoming ?? current ?? "";
}
