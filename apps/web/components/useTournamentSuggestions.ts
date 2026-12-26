"use client";

import { useEffect, useMemo, useState } from "react";
import { getAccessToken } from "@/lib/storage";
import type { SuggestedTournament, SuggestionProfile } from "@/lib/tournamentSuggestions";
import type { FoundTournament } from "@/lib/desiredTournaments";

type Data = { key: string; tournaments: SuggestedTournament[]; profile: SuggestionProfile | null; error: string };

export function useTournamentSuggestions(enabled: boolean, filters: Record<string, string>) {
  const params = new URLSearchParams(filters).toString();
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<Data | null>(null);
  const key = `${params}#${retry}`;

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const token = getAccessToken();
    fetch(`/api/tournaments/suggestions?${params}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = (await response.json()) as { tournaments?: SuggestedTournament[]; profile?: SuggestionProfile | null; error?: string };
        if (!response.ok) throw new Error(result.error || "Could not load suggested tournaments.");
        if (controller.signal.aborted) return;
        setData({ key: `${params}#${retry}`, tournaments: result.tournaments ?? [], profile: result.profile ?? null, error: "" });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setData({
            key: `${params}#${retry}`,
            tournaments: [],
            profile: null,
            error: error instanceof Error ? error.message : "Could not load suggested tournaments.",
          });
        }
      });
    return () => controller.abort();
  }, [enabled, params, retry]);

  const current = data?.key === key ? data : null;
  const tournaments = useMemo(() => (current?.tournaments ?? []).slice(0, 8), [current]);
  const suggest = useMemo(() => {
    if (!current?.profile) return null;
    const byId = new Map(tournaments.map((event) => [event.id, event.suggestion]));
    return (event: FoundTournament) => byId.get(event.id) ?? null;
  }, [current, tournaments]);
  return {
    tournaments,
    loading: enabled && !current,
    error: current?.error ?? "",
    suggest,
    retry: () => setRetry((value) => value + 1),
  };
}
