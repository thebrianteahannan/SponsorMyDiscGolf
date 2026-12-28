"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { parseAceReplay, type Ace, type AceReplay as ReplayData } from "@/lib/game/aces";
import { syncAces } from "@/lib/game/acesClient";
import { shirtPrintFor, withShirtPrint, type ShirtPrint } from "@/lib/game/avatar";
import { getAccessToken, getCurrentUser } from "@/lib/storage";

const AceReplay = dynamic(() => import("./AceReplay"), { ssr: false });

export default function ProfileLightning({ userId, slug, shirtPrint, kind = "lightning" }: { userId?: string; slug?: string; shirtPrint?: ShirtPrint; kind?: "lightning" | "animal" }) {
  const [strikes, setStrikes] = useState<Ace[]>([]);
  const [replay, setReplay] = useState<ReplayData | null>(null);
  const [replayAt, setReplayAt] = useState("");
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState("");
  const close = useCallback(() => setReplay(null), []);

  const load = useCallback(async (extra: Record<string, string> = {}) => {
    const token = getAccessToken();
    const params = new URLSearchParams({ kind, ...(slug ? { slug } : {}), ...extra });
    const response = await fetch(`/api/game/aces?${params}`, { cache: "no-store", headers: token ? { Authorization: `Bearer ${token}` } : undefined });
    if (!response.ok) throw new Error("Could not load lightning replays.");
    return response.json();
  }, [slug, kind]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        if (userId) await syncAces(userId).catch(() => undefined);
        const data = await load() as { aces: Ace[] };
        if (active) setStrikes(data.aces);
      } catch { /* The section stays hidden when nothing can be loaded. */ }
    };
    void refresh();
    if (userId) window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [userId, load]);

  async function watch(strike: Ace) {
    setLoading(strike.id);
    setError("");
    try {
      const parsed = parseAceReplay((await load({ ace: strike.id })).replay);
      if (!parsed || !(kind === "animal" ? parsed.animal : parsed.lightning)) throw new Error("Missing replay.");
      const print = shirtPrint ?? shirtPrintFor(userId ? getCurrentUser()?.profile : null);
      setReplayAt(strike.createdAt);
      setReplay({ ...parsed, avatar: withShirtPrint(parsed.avatar, print) });
    } catch {
      setError("Could not load this replay. Please try again.");
    } finally {
      setLoading(null);
    }
  }

  if (!strikes.length) return null;
  const content = (
    <div className="rounded-2xl border border-line bg-card p-5">
      <h2 className="mb-3 font-display text-2xl">{kind === "animal" ? "🐿️ Animal bonks" : "⚡ Lightning strikes"} ({strikes.length})</h2>
      {error ? <p role="alert" className="mb-3 text-sm text-[#ff8f8f]">{error}</p> : null}
      {replay ? <AceReplay replay={replay} onClose={close} at={replayAt} /> : null}
      <ul className="max-h-[480px] space-y-2 overflow-y-auto">
        {strikes.map((s) => (
          <li key={s.id} className="rounded-lg border border-line bg-inset p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{s.holeName}</span>
              <span className="text-sm font-semibold text-[#ffe14d]">{s.animal ? `${s.animal === "bird" ? "🐦 Bird" : "🐿️ Squirrel"} bonked` : s.lightning === "player" ? "Player struck" : "Disc struck"}</span>
            </div>
            <p className="mt-1 text-sm text-muted">{s.distance} ft · Par {s.par}{s.disc ? ` · ${s.disc}` : ""}</p>
            <p className="mt-1 text-xs text-muted">{new Date(s.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</p>
            {s.hasReplay ? (
              <button type="button" disabled={loading !== null} onClick={() => void watch(s)} className="mt-2 rounded-full border border-neon px-4 py-1.5 text-sm font-semibold text-neon disabled:opacity-50">
                {loading === s.id ? "Loading replay…" : "Watch replay"}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
  return slug ? <section>{content}</section> : <section className="mx-auto mt-6 max-w-3xl px-4 sm:px-6">{content}</section>;
}
