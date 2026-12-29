"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import AdForm from "./AdForm";
import SponsorOfferList from "./SponsorOfferList";
import AdPreview from "./AdPreview";
import { AD_PLACEMENTS, money, placementLabel, type AdPrices, type SponsorAccount, type SponsorAd } from "@/lib/game/ads";
import { securityButton, securityCard, securityInput, securityRequest, securitySecondary } from "@/lib/securityClient";
import { AuthFlowError, getAccessToken, loginUser, logoutUser, storeVerifiedSession } from "@/lib/storage";
import type { UserAccount } from "@/lib/types";

type Data = {
  prices: AdPrices;
  sponsor: SponsorAccount | null;
  ads: SponsorAd[];
  signedIn: boolean;
  admin?: boolean;
};

export default function SponsorPortal() {
  const [data, setData] = useState<Data | null>(null);
  const [now, setNow] = useState(0);
  const [mode, setMode] = useState<"register" | "login">("register");
  const [mfa, setMfa] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<SponsorAd | null>(null);
  const [formKey, setFormKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const next = await securityRequest<Data>("/api/sponsors/ads");
      setNow(Date.now());
      setData(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the sponsor portal.");
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function authenticate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (key: string) => String(form.get(key) ?? "");
    setBusy(true);
    setError("");
    try {
      if (mode === "login" && !data?.signedIn) {
        await loginUser(value("email").trim(), value("password"), value("code").trim());
      } else {
        const response = await fetch("/api/sponsors/register", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(data?.signedIn ? { Authorization: `Bearer ${getAccessToken()}` } : {}),
          },
          body: JSON.stringify({
            business: value("business"),
            contact: value("contact"),
            email: value("email"),
            password: value("password"),
          }),
        });
        const result = await response.json() as { error?: string; user?: UserAccount; session?: { access_token?: string } };
        if (!response.ok) throw new Error(result.error || "Could not create the sponsor account.");
        if (result.user && result.session?.access_token) storeVerifiedSession(result.user, result.session.access_token);
      }
      window.dispatchEvent(new Event("sponsor-session-change"));
      await load();
    } catch (err) {
      if (err instanceof AuthFlowError && err.details.mfaRequired) setMfa(true);
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function act(ad: SponsorAd, action: "delete" | "pause" | "resume") {
    if (action === "delete" && !window.confirm("Delete this ad?")) return;
    setError("");
    setNotice("");
    try {
      const result = await securityRequest<{ ads: SponsorAd[] }>("/api/sponsors/ads", { action, id: ad.id });
      setData((d) => d ? { ...d, ads: result.ads } : d);
      if (editing?.id === ad.id) setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the ad.");
    }
  }

  const login = mode === "login" && !data?.signedIn;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 text-ink sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">{data?.sponsor ? data.sponsor.business : "Advertise in Virtual Disc Golf"}</h1>
          <p className="mt-2 max-w-2xl text-muted">
            Put your business on tee signs, around the basket, along out-of-bounds walls, and on the screen when players finish a hole.
          </p>
        </div>
        <div className="flex gap-4 text-sm">
          <Link href="/game" className="text-neon underline">Play Virtual Disc Golf</Link>
          {data?.admin ? <Link href="/admin/ads" className="text-neon underline">Review ads</Link> : null}
        </div>
      </div>

      {error ? <p role="alert" className="rounded-lg border border-line bg-card p-3 text-sm text-[#ff8f8f]">{error}</p> : null}
      {notice ? <p role="status" className="rounded-lg border border-neon/50 bg-card p-3 text-sm text-neon">{notice}</p> : null}

      {!data ? (!error ? <p className="text-muted">Loading…</p> : null) : data.sponsor ? (
        <>
          <AdForm
            key={`${editing?.id ?? "new"}-${formKey}`}
            business={data.sponsor.business}
            prices={data.prices}
            editing={editing}
            onCancel={() => setEditing(null)}
            onSaved={(ads) => {
              setData((d) => d ? { ...d, ads } : d);
              setEditing(null);
              setFormKey((k) => k + 1);
              setError("");
              setNotice("Your ad was submitted for administrator approval.");
            }}
          />
          <section className="space-y-4">
            <h2 className="font-display text-2xl">Your ads</h2>
            {!data.ads.length ? <p className="text-muted">You haven&apos;t submitted any ads yet.</p> : null}
            <div className="grid gap-4 md:grid-cols-2">
              {data.ads.map((ad) => {
                const expired = Boolean(ad.expiresAt && Date.parse(ad.expiresAt) <= now);
                const status = expired ? "Expired" : ad.status === "pending" ? "Pending approval"
                  : ad.status === "approved" ? "Approved" : ad.status === "paused" ? "Paused" : "Rejected";
                return (
                  <article key={ad.id} className={securityCard}>
                    <AdPreview ad={ad} />
                    <div className="flex flex-wrap justify-between gap-2 text-sm">
                      <span className="font-semibold">{placementLabel(ad.placement)}</span>
                      <span className={ad.status === "approved" && !expired ? "text-neon" : "text-gold"}>{status}</span>
                    </div>
                    <p className="text-sm text-muted">
                      {ad.days} days
                      {ad.price ? ` · ${money(ad.price)} · ${ad.paid ? "Paid" : "Awaiting payment"}` : ""}
                      {ad.expiresAt ? ` · ${expired ? "Ended" : "Ends"} ${new Date(ad.expiresAt).toLocaleDateString()}` : ""}
                    </p>
                    <p className="text-sm text-muted">{ad.impressions} impressions · {ad.clicks} clicks</p>
                    {ad.reviewNote ? <p className="text-sm">Administrator note: {ad.reviewNote}</p> : null}
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={securitySecondary} onClick={() => { setEditing(ad); setNotice(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                        {expired ? "Renew" : "Edit"}
                      </button>
                      {ad.status === "approved" && !expired ? <button type="button" className={securitySecondary} onClick={() => void act(ad, "pause")}>Pause</button> : null}
                      {ad.status === "paused" && !expired ? <button type="button" className={securitySecondary} onClick={() => void act(ad, "resume")}>Resume</button> : null}
                      <button type="button" className={securitySecondary} onClick={() => void act(ad, "delete")}>Delete</button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
          <SponsorOfferList />
        </>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <form onSubmit={authenticate} className={securityCard}>
            <h2 className="font-display text-2xl">{data.signedIn ? "Create your sponsor profile" : login ? "Sponsor log in" : "Create a sponsor account"}</h2>
            {!login ? (
              <>
                <label className="block text-sm">Business name<input name="business" required maxLength={60} className={securityInput} /></label>
                <label className="block text-sm">Contact name<input name="contact" required maxLength={100} autoComplete="name" className={securityInput} /></label>
              </>
            ) : null}
            {!data.signedIn ? (
              <>
                <label className="block text-sm">Email<input name="email" type={login ? "text" : "email"} required autoComplete="email" className={securityInput} /></label>
                <label className="block text-sm">Password<input name="password" type="password" required minLength={login ? undefined : 8} autoComplete={login ? "current-password" : "new-password"} className={securityInput} /></label>
              </>
            ) : null}
            {login && mfa ? <label className="block text-sm">Authentication code<input name="code" required inputMode="numeric" className={securityInput} /></label> : null}
            <button className={securityButton} disabled={busy}>{busy ? "Please wait…" : login ? "Log in" : data.signedIn ? "Create sponsor profile" : "Sign up as a sponsor"}</button>
            {!data.signedIn ? (
              <p className="text-sm text-muted">
                {login ? "New sponsor? " : "Already have an account? "}
                <button type="button" className="text-neon underline" onClick={() => { setMode(login ? "register" : "login"); setError(""); setMfa(false); }}>
                  {login ? "Sign up" : "Log in"}
                </button>
              </p>
            ) : (
              <button type="button" className="text-sm text-muted underline" onClick={() => { logoutUser(); window.dispatchEvent(new Event("sponsor-session-change")); void load(); }}>Use a different account</button>
            )}
          </form>
          <section className={securityCard}>
            <h2 className="font-display text-2xl">Advertising placements</h2>
            <ul className="divide-y divide-line">
              {AD_PLACEMENTS.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 py-2 text-sm">
                  <div><div className="font-semibold">{p.label}</div><div className="text-muted">{p.description}</div></div>
                  {typeof data.prices[p.id] === "number" ? <div className="shrink-0 text-neon">{money(data.prices[p.id]!)} / 30 days</div> : null}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </main>
  );
}
