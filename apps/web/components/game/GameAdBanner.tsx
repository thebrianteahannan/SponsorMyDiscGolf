"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AdPreview from "@/components/sponsors/AdPreview";
import { placementLabel, scorePlacement, type PublicAd } from "@/lib/game/ads";
import { loadGameAds, shuffledAds, trackAds } from "@/lib/game/adsClient";

export function ScoreAd({ strokes, par }: { strokes: number; par: number }) {
  const placement = scorePlacement(strokes, par);
  const [ad, setAd] = useState<PublicAd | null>(null);

  useEffect(() => {
    let active = true;
    void loadGameAds().then((ads) => {
      if (!active) return;
      const selected = shuffledAds(ads, placement)[0] ?? null;
      setAd(selected);
      if (selected) trackAds("impression", [selected.id]);
    });
    return () => { active = false; };
  }, [placement]);

  if (!ad) return null;
  const preview = <AdPreview ad={ad} />;
  return (
    <div className="mt-3">
      <p className="mb-1 text-xs uppercase tracking-wider text-muted">Sponsored by {ad.business}</p>
      {ad.website ? (
        <a href={ad.website} target="_blank" rel="noopener noreferrer sponsored" onClick={() => trackAds("click", [ad.id])} className="block">
          {preview}
        </a>
      ) : preview}
    </div>
  );
}

export function CourseAdLinks() {
  const [ads, setAds] = useState<PublicAd[]>([]);
  useEffect(() => {
    let active = true;
    void loadGameAds().then((loaded) => {
      if (active) setAds(loaded.filter((ad) => ["tee", "basket", "ob"].includes(ad.placement) && ad.website));
    });
    return () => { active = false; };
  }, []);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-muted">
      {ads.length ? <span>Course sponsors:</span> : null}
      {ads.map((ad) => (
        <a key={ad.id} href={ad.website} target="_blank" rel="noopener noreferrer sponsored"
          onClick={() => trackAds("click", [ad.id])} className="text-ink underline"
          title={placementLabel(ad.placement)}>
          {ad.business}
        </a>
      ))}
      <Link href="/sponsors" className="ml-auto text-neon underline">Advertise in this game</Link>
    </div>
  );
}
