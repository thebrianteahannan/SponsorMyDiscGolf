"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DiscLoader from "@/components/DiscLoader";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { isAdminPdga } from "@/lib/admin";
import { getCurrentUser, refreshCurrentUser } from "@/lib/storage";
import type { SocialFindAccount, SocialFindCatalog } from "@/lib/socialFindTypes";

function networkLabel(network: string) {
  if (network === "youtube") return "YouTube";
  if (network === "tiktok") return "TikTok";
  return `${network[0]?.toUpperCase() ?? ""}${network.slice(1)}`;
}

function statusLabel(account: SocialFindAccount) {
  if (account.status === "loaded") return "Loaded from PDGA";
  if (account.status === "already-loaded") return "Already loaded";
  if (account.status === "matched") return "Matched PDGA";
  if (account.status === "skipped") return "Skipped";
  return "Needs review";
}

export default function AdminSocialFinds() {
  useBrowserStorage();
  const [user, setUser] = useState(() => getCurrentUser());
  const adminPdga = user?.profile.pdgaNumber ?? "";
  const [catalog, setCatalog] = useState<SocialFindCatalog>({
    running: false,
    message: "",
    updatedAt: "",
    accounts: [],
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void refreshCurrentUser().then(setUser);
  }, []);

  async function loadCatalog() {
    const response = await fetch(`/api/admin/social-find?adminPdga=${encodeURIComponent(adminPdga)}`);
    const data = (await response.json()) as SocialFindCatalog & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not load social finds.");
    setCatalog(data);
    setLoading(false);
  }

  useEffect(() => {
    if (!isAdminPdga(adminPdga)) return;
    void loadCatalog().catch((err) => {
      setError(err instanceof Error ? err.message : "Could not load social finds.");
      setLoading(false);
    });
  }, [adminPdga]);

  useEffect(() => {
    if (!catalog.running || !isAdminPdga(adminPdga)) return;
    const timer = window.setInterval(() => {
      void loadCatalog().catch(() => undefined);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [catalog.running, adminPdga]);

  if (!isAdminPdga(adminPdga)) {
    return <p className="mx-auto max-w-6xl px-4 py-16 text-muted">Admin access required.</p>;
  }

  const accounts = [...catalog.accounts].sort((a, b) => b.followers - a.followers);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl text-forest-dark">Social finds</h1>
      <p className="mt-3 text-sm text-muted">
        Popular disc golf accounts found on social media, matched back to PDGA when the name is clear.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="rounded-full bg-neon px-4 py-2 text-sm font-semibold text-desk disabled:cursor-not-allowed disabled:opacity-40"
          disabled={catalog.running}
          onClick={() => {
            setError("");
            void fetch("/api/admin/social-find", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ adminPdga }),
            })
              .then(async (response) => {
                const data = (await response.json()) as SocialFindCatalog & { error?: string };
                if (!response.ok) throw new Error(data.error ?? "Could not start social discovery.");
                setCatalog(data);
              })
              .catch((err) => setError(err instanceof Error ? err.message : "Could not start social discovery."));
          }}
        >
          {catalog.running ? "Finding socials…" : "Find popular social golfers"}
        </button>
        <Link href="/admin" className="text-sm text-muted hover:text-neon">
          Back to admin players
        </Link>
      </div>
      {catalog.message ? <p className="mt-3 text-sm text-neon">{catalog.message}</p> : null}
      {error ? <p className="mt-3 text-sm text-gold">{error}</p> : null}
      {loading || catalog.running ? <DiscLoader message={catalog.message || "Loading social finds…"} /> : null}
      <p className="mt-4 text-sm text-muted">
        {accounts.length} {accounts.length === 1 ? "account" : "accounts"}
      </p>
      <div className="mt-4 grid gap-3">
        {accounts.map((account) => (
          <article key={account.id} className="rounded-2xl border border-line bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-forest-dark">{account.displayName || account.handle}</p>
                <p className="mt-1 text-sm text-muted">
                  {networkLabel(account.network)} · @{account.handle} · {account.followers.toLocaleString()} followers
                </p>
                <p className="mt-1 text-sm text-muted">{statusLabel(account)}</p>
                {account.playerName ? (
                  <p className="mt-1 text-sm text-ink">
                    {account.playerName}
                    {account.pdgaNumber ? ` · PDGA #${account.pdgaNumber}` : ""}
                  </p>
                ) : null}
                {account.note ? <p className="mt-1 text-xs text-muted">{account.note}</p> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={account.url}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
                >
                  Open social
                </a>
                {account.playerSlug ? (
                  <Link
                    href={`/players/${account.playerSlug}`}
                    className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
                  >
                    Open player
                  </Link>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
