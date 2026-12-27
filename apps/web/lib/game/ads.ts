export const AD_PLACEMENTS = [
  { id: "tee", label: "Tee sign", description: "A sponsor sign beside the tee pad." },
  { id: "basket", label: "Hole sponsor", description: "A sponsor skirt around the base of the basket." },
  { id: "ob", label: "Out-of-bounds walls", description: "Sponsor walls along the edges of the fairway." },
  { id: "ace", label: "Ace", description: "Shown when a player throws a hole in one." },
  { id: "birdie", label: "Birdie or better", description: "Shown when a player finishes under par, excluding aces." },
  { id: "par", label: "Par", description: "Shown when a player finishes at par." },
  { id: "bogey", label: "Bogey", description: "Shown when a player finishes one over par." },
  { id: "double", label: "Double bogey", description: "Shown when a player finishes two over par." },
  { id: "over", label: "Triple bogey or worse", description: "Shown when a player finishes three or more over par." },
] as const;

export type AdPlacement = typeof AD_PLACEMENTS[number]["id"];
export type AdStatus = "pending" | "approved" | "rejected" | "paused";
export type AdPrices = Partial<Record<AdPlacement, number | null>>;

export type SponsorAccount = {
  userId: string;
  email: string;
  business: string;
  contact: string;
  createdAt: string;
};

export type PublicAd = {
  id: string;
  placement: AdPlacement;
  business: string;
  message: string;
  website: string;
  image: string;
  background: string;
  color: string;
  expiresAt?: string;
};

export type SponsorAd = PublicAd & {
  userId: string;
  email: string;
  days: number;
  price: number | null;
  paid: boolean;
  status: AdStatus;
  reviewNote: string;
  createdAt: string;
  updatedAt: string;
  impressions: number;
  clicks: number;
};

export function placementLabel(id: AdPlacement) {
  return AD_PLACEMENTS.find((p) => p.id === id)?.label ?? id;
}

export function isPlacement(value: unknown): value is AdPlacement {
  return AD_PLACEMENTS.some((p) => p.id === value);
}

export function scorePlacement(strokes: number, par: number): AdPlacement {
  if (strokes === 1) return "ace";
  const diff = strokes - par;
  if (diff < 0) return "birdie";
  if (diff === 0) return "par";
  if (diff === 1) return "bogey";
  if (diff === 2) return "double";
  return "over";
}

export function adIsLive(ad: SponsorAd, now = Date.now()) {
  return ad.status === "approved"
    && (!ad.price || ad.paid)
    && (!ad.expiresAt || Date.parse(ad.expiresAt) > now);
}

export function publicAd(ad: SponsorAd): PublicAd {
  return {
    id: ad.id,
    placement: ad.placement,
    business: ad.business,
    message: ad.message,
    website: ad.website,
    image: ad.image,
    background: ad.background,
    color: ad.color,
    expiresAt: ad.expiresAt,
  };
}

export function money(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

export function parseAd(value: unknown): Omit<PublicAd, "id" | "expiresAt"> & { days: number } {
  if (!value || typeof value !== "object") throw new Error("Invalid ad.");
  const v = value as Record<string, unknown>;
  const business = typeof v.business === "string" ? v.business.trim() : "";
  const message = typeof v.message === "string" ? v.message.trim() : "";
  const website = typeof v.website === "string" ? v.website.trim() : "";
  const image = typeof v.image === "string" ? v.image : "";
  if (!isPlacement(v.placement)) throw new Error("Choose where your ad should appear.");
  if (!business || business.length > 60) throw new Error("Enter a business name of up to 60 characters.");
  if (message.length > 100) throw new Error("Keep the ad message to 100 characters or fewer.");
  let normalized = "";
  if (website) {
    try {
      const url = new URL(website);
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
      normalized = url.toString();
    } catch {
      throw new Error("Enter a website starting with https:// or http://.");
    }
    if (normalized.length > 500) throw new Error("The website address is too long.");
  }
  if (image && (image.length > 350000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image))) {
    throw new Error("Upload a smaller PNG, JPEG, or WebP image.");
  }
  const background = typeof v.background === "string" && /^#[0-9a-f]{6}$/i.test(v.background) ? v.background : "#123d32";
  const color = typeof v.color === "string" && /^#[0-9a-f]{6}$/i.test(v.color) ? v.color : "#ffffff";
  const days = Number(v.days);
  if (![30, 60, 90].includes(days)) throw new Error("Choose a campaign length of 30, 60, or 90 days.");
  return { placement: v.placement, business, message, website: normalized, image, background, color, days };
}
