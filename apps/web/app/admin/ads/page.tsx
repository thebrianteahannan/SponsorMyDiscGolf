"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import AdPreview from "@/components/sponsors/AdPreview";
import { AD_PLACEMENTS, adIsLive, money, placementLabel, type AdPlacement, type AdPrices, type SponsorAd } from "@/lib/game/ads";
import { securityButton, securityCard, securityInput, securityRequest, securitySecondary } from "@/lib/securityClient";

function ReviewCard({ ad, busy, act }: {
  ad: SponsorAd;
  busy: boolean;
  act: (ad: SponsorAd, action: string, extra?: Record<string, unknown>) => Promise<void>;
}) {
  const [now] = useState(() => Date.now());
  const [note, setNote] = useState(ad.reviewNote);
  const [price, setPrice] = useState(ad.price === null ? "" : String(ad.price));
  const expired = Boolean(ad.expiresAt && Date.parse(ad.expiresAt) <= now);
  return (
    <article className={securityCard}>
      <AdPreview ad={ad} />
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-display text-xl">{placementLabel(ad.placement)}</h2>
        <span className={adIsLive(ad, now) ? "text-neon" : "text-gold"}>
          {expired ? "Expired" : ad.status === "pending" ? "Pending approval" : ad.status[0].toUpperCase() + ad.status.slice(1)}
        </span>
      </div>
      <div className="space-y-1 break-words text-sm text-muted">
        <p>{ad.business} · {ad.email}</p>
        <p>{ad.days} days{ad.expiresAt ? ` · Ends ${new Date(ad.expiresAt).toLocaleDateString()}` : ""} · {ad.impressions} impressions · {ad.clicks} clicks</p>
        {ad.website ? <p><a href={ad.website} target="_blank" rel="noopener noreferrer sponsored" className="text-neon underline">{ad.website}</a></p> : null}
        <p>{ad.price === null ? "No price set" : `${money(ad.price)} · ${ad.price === 0 ? "Free" : ad.paid ? "Paid" : "Awaiting payment"}`}</p>
      </div>
      {!ad.paid ? (
        <div className="flex items-end gap-2">
          <label className="block flex-1 text-sm">Campaign price ($)
            <input type="number" min="0" max="300000" step="0.01" className={securityInput} value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <button type="button" disabled={busy || price === ""} className={securitySecondary} onClick={() => void act(ad, "quote", { price })}>Set price</button>
        </div>
      ) : null}
      <label className="block text-sm">Note to sponsor
        <textarea className={securityInput} maxLength={500} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        {ad.price ? <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act(ad, "paid")}>{ad.paid ? "Mark unpaid" : "Mark as paid"}</button> : null}
        {ad.status !== "approved" || expired ? (
          <button type="button" disabled={busy || Boolean(ad.price && !ad.paid) || (!ad.paid && price !== (ad.price === null ? "" : String(ad.price)))} className={securityButton} onClick={() => void act(ad, "approve", { note })}>Approve</button>
        ) : null}
        {ad.status === "pending" ? <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act(ad, "reject", { note })}>Reject</button> : null}
        {ad.status === "approved" || ad.status === "paused" ? <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act(ad, "remove", { note })}>Remove from game</button> : null}
      </div>
    </article>
  );
}

export default function AdminAdsPage() {
  const [ads, setAds] = useState<SponsorAd[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("pending");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (resetPrices = false) => {
    try {
      const data = await securityRequest<{ ads: SponsorAd[]; prices: AdPrices }>("/api/admin/ads");
      setAds(data.ads);
      if (resetPrices) {
        setPrices(Object.fromEntries(AD_PLACEMENTS.map((p) => [p.id, data.prices[p.id] == null ? "" : String(data.prices[p.id])])));
      }
      setLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load ads.");
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load(true));
  }, [load]);

  async function act(ad: SponsorAd, action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await securityRequest("/api/admin/ads", { action, id: ad.id, updatedAt: ad.updatedAt, ...extra });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the ad.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function savePrices() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const value: AdPrices = {};
      for (const p of AD_PLACEMENTS) {
        const raw = prices[p.id] ?? "";
        value[p.id as AdPlacement] = raw === "" ? null : Number(raw);
      }
      await securityRequest("/api/admin/ads", { action: "prices", prices: value });
      setNotice("Advertising prices saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save prices.");
    } finally {
      setBusy(false);
    }
  }

  const visible = ads.filter((ad) => filter === "all" || ad.status === filter);
  const revenue = ads.reduce((sum, ad) => sum + (ad.paid ? ad.price ?? 0 : 0), 0);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 text-ink sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">Sponsor ad review</h1>
        <div className="flex items-center gap-3">
          <Link href="/sponsors" className="text-sm text-neon underline">Sponsor portal</Link>
          <button type="button" className={securitySecondary} onClick={() => { setError(""); void load(); }}>Refresh</button>
        </div>
      </div>
      {error ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}
      {notice ? <p role="status" className="text-sm text-neon">{notice}</p> : null}
      {loaded ? (
        <>
          <section className={securityCard}>
            <h2 className="font-display text-2xl">Advertising prices</h2>
            <p className="text-sm text-muted">Set the price for 30 days in each placement. Leave a price blank to arrange pricing individually. New prices apply to new submissions.</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {AD_PLACEMENTS.map((p) => (
                <label key={p.id} className="block text-sm">{p.label} ($)
                  <input type="number" min="0" max="100000" step="0.01" className={securityInput} value={prices[p.id] ?? ""} onChange={(e) => setPrices((old) => ({ ...old, [p.id]: e.target.value }))} />
                </label>
              ))}
            </div>
            <button type="button" className={securityButton} disabled={busy} onClick={() => void savePrices()}>Save prices</button>
          </section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="text-sm">Show
              <select className="ml-2 rounded-lg border border-line bg-inset px-3 py-2" value={filter} onChange={(e) => setFilter(e.target.value)}>
                <option value="pending">Pending approval ({ads.filter((a) => a.status === "pending").length})</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected or removed</option>
                <option value="paused">Paused</option>
                <option value="all">All ads</option>
              </select>
            </label>
            <p className="text-sm text-muted">{ads.filter((a) => adIsLive(a)).length} live ads · {money(revenue)} recorded as paid</p>
          </div>
          {visible.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {visible.map((ad) => <ReviewCard key={`${ad.id}-${ad.updatedAt}`} ad={ad} busy={busy} act={act} />)}
            </div>
          ) : <p className="text-muted">No ads in this category.</p>}
        </>
      ) : null}
    </main>
  );
}
