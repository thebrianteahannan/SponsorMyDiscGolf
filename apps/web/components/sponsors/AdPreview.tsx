import type { PublicAd } from "@/lib/game/ads";

export default function AdPreview({ ad }: { ad: Pick<PublicAd, "business" | "message" | "image" | "background" | "color"> }) {
  return (
    <div
      className="flex min-h-28 w-full items-center justify-center gap-3 overflow-hidden rounded-lg border border-white/20 p-4"
      style={{ backgroundColor: ad.background, color: ad.color }}
    >
      {ad.image ? (
        // Uploaded images are stored as compressed data URLs.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={ad.image} alt="" className="max-h-20 w-20 shrink-0 object-contain" />
      ) : null}
      <div className="min-w-0 break-words text-center">
        <div className="text-xl font-bold leading-tight">{ad.business || "Your business"}</div>
        {ad.message ? <div className="mt-1 text-sm">{ad.message}</div> : null}
      </div>
    </div>
  );
}
