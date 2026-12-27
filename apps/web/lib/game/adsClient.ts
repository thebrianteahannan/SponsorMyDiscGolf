import type { AdPlacement, PublicAd } from "./ads";

let cached: { at: number; promise: Promise<PublicAd[]> } | null = null;

export function loadGameAds(): Promise<PublicAd[]> {
  if (cached && Date.now() - cached.at < 15000) return cached.promise;
  const promise = fetch("/api/sponsors/ads?public=1", { cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) throw new Error("Could not load ads.");
      const data = await response.json() as { ads: PublicAd[] };
      return data.ads.filter((ad) => !ad.expiresAt || Date.parse(ad.expiresAt) > Date.now());
    })
    .catch(() => {
      cached = null;
      return [] as PublicAd[];
    });
  cached = { at: Date.now(), promise };
  return promise;
}

export function shuffledAds(ads: PublicAd[], placement: AdPlacement) {
  const result = ads.filter((ad) => ad.placement === placement);
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function trackAds(action: "impression" | "click", ids: string[]) {
  if (!ids.length) return;
  void fetch("/api/sponsors/ads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ids: [...new Set(ids)].slice(0, 20) }),
    keepalive: true,
  }).catch(() => {});
}
