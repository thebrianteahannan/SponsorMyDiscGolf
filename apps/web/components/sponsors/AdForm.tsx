"use client";

import { useState, type FormEvent } from "react";
import AdPreview from "./AdPreview";
import { AD_PLACEMENTS, money, type AdPlacement, type AdPrices, type SponsorAd } from "@/lib/game/ads";
import { securityButton, securityCard, securityInput, securityRequest, securitySecondary } from "@/lib/securityClient";

async function compressImage(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("Choose a PNG, JPEG, or WebP image.");
  }
  if (file.size > 10 * 1024 * 1024) throw new Error("Choose an image smaller than 10 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not read this image.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    let result = canvas.toDataURL("image/webp", 0.85);
    if (!result.startsWith("data:image/webp")) result = canvas.toDataURL("image/png");
    if (result.length > 350000) {
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      result = canvas.toDataURL("image/jpeg", 0.75);
    }
    if (result.length > 350000) throw new Error("Choose a smaller image.");
    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function AdForm({ business, prices, editing, onSaved, onCancel }: {
  business: string;
  prices: AdPrices;
  editing: SponsorAd | null;
  onSaved: (ads: SponsorAd[]) => void;
  onCancel: () => void;
}) {
  const [placement, setPlacement] = useState<AdPlacement>(editing?.placement ?? "tee");
  const [name, setName] = useState(editing?.business ?? business);
  const [message, setMessage] = useState(editing?.message ?? "");
  const [website, setWebsite] = useState(editing?.website ?? "");
  const [image, setImage] = useState(editing?.image ?? "");
  const [background, setBackground] = useState(editing?.background ?? "#123d32");
  const [color, setColor] = useState(editing?.color ?? "#ffffff");
  const [days, setDays] = useState(editing?.days ?? 30);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const monthly = prices[placement];
  const [now] = useState(() => Date.now());
  const expired = Boolean(editing?.expiresAt && Date.parse(editing.expiresAt) <= now);
  const same = editing && !expired && editing.placement === placement && editing.days === days;
  const price = same ? editing.price : typeof monthly === "number" ? monthly * days / 30 : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await securityRequest<{ ads: SponsorAd[] }>("/api/sponsors/ads", {
        action: "submit",
        ...(editing ? { id: editing.id } : {}),
        ad: { placement, business: name, message, website, image, background, color, days },
      });
      onSaved(result.ads);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit the ad.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={securityCard}>
      <h2 className="font-display text-2xl">{editing ? "Edit and resubmit ad" : "Create an ad"}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          Ad placement
          <select className={securityInput} value={placement} onChange={(e) => setPlacement(e.target.value as AdPlacement)}>
            {AD_PLACEMENTS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}{typeof prices[p.id] === "number" ? ` — ${money(prices[p.id]!)} / 30 days` : ""}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-muted">{AD_PLACEMENTS.find((p) => p.id === placement)?.description}</span>
        </label>
        <label className="block text-sm">
          Campaign length
          <select className={securityInput} value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[30, 60, 90].map((d) => <option key={d} value={d}>{d} days</option>)}
          </select>
        </label>
        <label className="block text-sm">
          Business name
          <input className={securityInput} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block text-sm">
          Website (optional)
          <input className={securityInput} type="url" maxLength={500} placeholder="https://example.com" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
        <label className="block text-sm sm:col-span-2">
          Ad message (optional)
          <input className={securityInput} maxLength={100} value={message} onChange={(e) => setMessage(e.target.value)} />
        </label>
        <label className="block text-sm">
          Logo or image (optional)
          <input
            className={securityInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setUploading(true);
              setError("");
              try {
                setImage(await compressImage(file));
              } catch (err) {
                setError(err instanceof Error ? err.message : "Could not read this image.");
              } finally {
                setUploading(false);
              }
            }}
          />
          {image ? <button type="button" className="mt-2 text-sm underline" onClick={() => setImage("")}>Remove image</button> : null}
        </label>
        <div className="flex gap-4">
          <label className="block text-sm">Background<input type="color" className={securityInput + " h-11"} value={background} onChange={(e) => setBackground(e.target.value)} /></label>
          <label className="block text-sm">Text<input type="color" className={securityInput + " h-11"} value={color} onChange={(e) => setColor(e.target.value)} /></label>
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm text-muted">Preview</p>
        <AdPreview ad={{ business: name, message, image, background, color }} />
      </div>
      <p className="text-sm">
        {price === null || price === undefined
          ? "Pricing will be arranged with the site administrator."
          : price === 0 ? "Price: Free" : `Campaign price: ${money(price)}. The site administrator will arrange payment.`}
      </p>
      <p className="text-sm text-muted">Your ad will appear in the game after an administrator approves it.</p>
      {error ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}
      <div className="flex flex-wrap gap-3">
        <button className={securityButton} disabled={busy || uploading}>{busy ? "Submitting…" : "Submit for approval"}</button>
        {editing ? <button type="button" className={securitySecondary} onClick={onCancel}>Cancel</button> : null}
      </div>
    </form>
  );
}
