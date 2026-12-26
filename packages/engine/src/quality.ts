export type QualityTier = "mobile" | "desktop";

export type QualitySettings = {
  tier: QualityTier;
  pixelRatio: number;
  latheSegments: number;
  antialias: boolean;
};

export function detectQuality(): QualitySettings {
  const mobile =
    window.matchMedia("(max-width: 768px)").matches ||
    (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4);
  if (mobile) {
    return { tier: "mobile", pixelRatio: Math.min(window.devicePixelRatio, 1.5), latheSegments: 96, antialias: true };
  }
  return { tier: "desktop", pixelRatio: Math.min(window.devicePixelRatio, 2), latheSegments: 160, antialias: true };
}
