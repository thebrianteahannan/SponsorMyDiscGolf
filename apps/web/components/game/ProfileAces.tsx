"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { parseAceReplay, type Ace, type AceReplay as AceReplayData } from "@/lib/game/aces";

const AceReplay = dynamic(() => import("./AceReplay"), { ssr: false });
import { syncAces } from "@/lib/game/acesClient";
import { getAccessToken, getCurrentUser } from "@/lib/storage";
import { shirtPrintFor, withShirtPrint, type ShirtPrint } from "@/lib/game/avatar";

export default function ProfileAces({ userId, slug, shirtPrint }: { userId?: string; slug?: string; shirtPrint?: ShirtPrint }) {
  const [aces, setAces] = useState<Ace[] | null>(null);
  const [error, setError] = useState("");
  const [replay, setReplay] = useState<AceReplayData | null>(null);
  const [replayAt, setReplayAt] = useState("");
  const [loadingReplay, setLoadingReplay] = useState<string | null>(null);
  const [replayError, setReplayError] = useState("");
  const closeReplay = useCallback(() => setReplay(null), []);

  async function watchReplay(ace: Ace) {
    setLoadingReplay(ace.id);
    setReplayError("");
    try {
      const token = getAccessToken();
      const params = new URLSearchParams({ ace: ace.id });
      if (slug) params.set("slug", slug);
      const response = await fetch(`/api/game/aces?${params}`, {
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const data = await response.json();
      const parsed = response.ok ? parseAceReplay(data.replay) : null;
      if (!parsed) throw new Error("Could not load this replay.");
      const print = shirtPrint ?? shirtPrintFor(userId ? getCurrentUser()?.profile : null);
      setReplayAt(ace.createdAt);
      setReplay({ ...parsed, avatar: withShirtPrint(parsed.avatar, print) });
    } catch {
      setReplayError("Could not load this replay. Please try again.");
    } finally {
      setLoadingReplay(null);
    }
  }

  useEffect(() => {
    let active = true;
    const load = async () => {
      let syncError = "";
      try {
        if (userId) {
          try {
            await syncAces(userId);
          } catch {
            syncError = "Some aces could not be saved to your profile yet.";
          }
        }
        const token = getAccessToken();
        const response = await fetch(
          slug ? `/api/game/aces?slug=${encodeURIComponent(slug)}` : "/api/game/aces",
          {
            cache: "no-store",
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          },
        );
        if (!response.ok) throw new Error("Could not load aces.");
        const data = (await response.json()) as { aces: Ace[] };
        if (active) {
          setAces(data.aces);
          setError(syncError);
        }
      } catch {
        if (active) setError("Could not load aces.");
      }
    };
    void load();
    const refresh = () => { void load(); };
    if (userId) window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [userId, slug]);

  if (slug && (!aces || aces.length === 0) && !error) return null;

  const content = (
    <div className="rounded-2xl border border-line bg-card p-5">
      <h2 className="mb-3 font-display text-2xl">
        {slug ? "Game aces" : "My game aces"}{aces ? ` (${aces.length})` : ""}
      </h2>
      {error ? <p role="alert" className="mb-3 text-sm text-[#ff8f8f]">{error}</p> : null}
      {replayError ? <p role="alert" className="mb-3 text-sm text-[#ff8f8f]">{replayError}</p> : null}
      {replay ? <AceReplay replay={replay} onClose={closeReplay} at={replayAt} /> : null}
      {!aces && !error ? <p className="text-sm text-muted">Loading aces…</p> : null}
      {aces?.length === 0 ? (
        <p className="text-sm text-muted">
          No aces yet. Finish a hole in one throw in the <Link href="/game" className="text-neon underline">disc golf game</Link> to save your first ace.
        </p>
      ) : null}
      {aces && aces.length > 0 ? (
        <ul className="max-h-[480px] space-y-2 overflow-y-auto">
          {aces.map((ace) => (
            <li key={ace.id} className="rounded-lg border border-line bg-inset p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{ace.holeName}</span>
                <span className="text-sm font-semibold text-neon">Ace</span>
              </div>
              <p className="mt-1 text-sm text-muted">
                {ace.distance} ft · Par {ace.par}{ace.disc ? ` · ${ace.disc}` : ""}
              </p>
              <p className="mt-1 text-xs text-muted">
                {new Date(ace.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
              </p>
              {ace.hasReplay ? (
                <button
                  type="button"
                  disabled={loadingReplay !== null}
                  onClick={() => void watchReplay(ace)}
                  className="mt-2 rounded-full border border-neon px-4 py-1.5 text-sm font-semibold text-neon disabled:opacity-50"
                >
                  {loadingReplay === ace.id ? "Loading replay…" : "Watch replay"}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );

  return slug ? <section>{content}</section> : (
    <section className="mx-auto mt-6 max-w-3xl px-4 sm:px-6">{content}</section>
  );
}
