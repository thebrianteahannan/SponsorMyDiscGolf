"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import DiscLoader from "@/components/DiscLoader";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { isAdminPdga } from "@/lib/admin";
import { getCurrentUser, refreshCurrentUser } from "@/lib/storage";
import type { SocialFindAccount, SocialFindCatalog } from "@/lib/socialFindTypes";
import { adminFetch } from "@/lib/adminFetch";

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

function normalizedName(name: string) {
  return name
    .toLowerCase()
    .replace(/\b(disc golf|discgolf|official|channel|vlogs?|dg)\b/gi, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function groupAccounts(accounts: SocialFindAccount[]) {
  const matchedNames = new Map<string, Set<string>>();
  for (const account of accounts) {
    if (!account.pdgaNumber) continue;
    for (const name of [account.playerName, account.displayName]) {
      const key = normalizedName(name || "");
      if (!key) continue;
      const ids = matchedNames.get(key) ?? new Set<string>();
      ids.add(account.pdgaNumber);
      matchedNames.set(key, ids);
    }
  }

  const groups = new Map<string, SocialFindAccount[]>();
  for (const account of accounts) {
    const name = normalizedName(account.displayName || "");
    const matches = matchedNames.get(name);
    let key: string;
    if (account.pdgaNumber) {
      key = `pdga:${account.pdgaNumber}`;
    } else if (matches?.size === 1 && !account.note?.startsWith("Several PDGA players share this name")) {
      key = `pdga:${[...matches][0]}`;
    } else if (name) {
      key = `name:${name}`;
    } else {
      key = `account:${account.id}`;
    }
    const group = groups.get(key);
    if (group) group.push(account);
    else groups.set(key, [account]);
  }
  return [...groups.entries()];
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
  const [visibleGroups, setVisibleGroups] = useState(50);

  useEffect(() => {
    void refreshCurrentUser().then(setUser);
  }, []);

  async function loadCatalog() {
    const response = await adminFetch(`/api/admin/social-find?adminPdga=${encodeURIComponent(adminPdga)}`);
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
  const groups = groupAccounts(accounts);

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
            void adminFetch("/api/admin/social-find", {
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
      {loading || (catalog.running && accounts.length === 0) ? (
        <DiscLoader message={catalog.message || "Loading social finds…"} />
      ) : null}
      <p className="mt-4 text-sm text-muted">
        {groups.length} {groups.length === 1 ? "group" : "groups"} · {accounts.length} {accounts.length === 1 ? "account" : "accounts"}
      </p>
      <div className="mt-4 grid gap-3">
        {groups.slice(0, visibleGroups).map(([key, group]) => {
          const first = group.find((account) => account.pdgaNumber) ?? group[0];
          const playerSlug = group.find((account) => account.playerSlug)?.playerSlug;
          const sameStatus = group.every(
            (account) => account.status === first.status && account.note === first.note,
          );
          return (
            <article key={key} className="rounded-2xl border border-line bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-forest-dark">
                    {first.playerName || first.displayName || first.handle}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-neon">
                    {group.reduce((total, account) => total + (account.followers || 0), 0).toLocaleString()} total followers
                  </p>
                  {first.pdgaNumber ? (
                    <p className="mt-1 text-sm text-ink">PDGA #{first.pdgaNumber}</p>
                  ) : null}
                  {sameStatus ? (
                    <>
                      <p className="mt-1 text-sm text-muted">{statusLabel(first)}</p>
                      {first.note ? <p className="mt-1 text-xs text-muted">{first.note}</p> : null}
                    </>
                  ) : null}
                </div>
                {playerSlug ? (
                  <Link
                    href={`/players/${playerSlug}`}
                    className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
                  >
                    Open player
                  </Link>
                ) : null}
              </div>
              <ul className="mt-3 divide-y divide-line border-t border-line">
                {group.map((account) => (
                  <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3 last:pb-0">
                    <div className="min-w-0 break-words">
                      <p className="text-sm text-muted">
                        {networkLabel(account.network)} · @{account.handle} · {account.followers.toLocaleString()} followers
                      </p>
                      {!sameStatus ? (
                        <>
                          <p className="mt-1 text-sm text-muted">{statusLabel(account)}</p>
                          {account.note ? <p className="mt-1 text-xs text-muted">{account.note}</p> : null}
                        </>
                      ) : null}
                    </div>
                    <a
                      href={account.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Open ${networkLabel(account.network)} @${account.handle}`}
                      className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
                    >
                      Open social
                    </a>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
      {groups.length > visibleGroups ? (
        <button
          type="button"
          onClick={() => setVisibleGroups((count) => count + 50)}
          className="mt-4 rounded-full border border-line px-4 py-2 text-sm font-semibold text-forest"
        >
          Show more ({groups.length - visibleGroups} remaining)
        </button>
      ) : null}
    </div>
  );
}
