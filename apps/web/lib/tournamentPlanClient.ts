import { getAccessToken } from "@/lib/storage";
import type { TournamentPlanData } from "@/lib/desiredTournaments";

export async function tournamentPlanRequest(slug?: string, change?: Record<string, unknown>): Promise<TournamentPlanData> {
  const token = getAccessToken();
  const response = await fetch(`/api/tournament-plan${slug ? `?slug=${encodeURIComponent(slug)}` : ""}`, {
    method: change ? "POST" : "GET",
    cache: "no-store",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(change ? { "Content-Type": "application/json" } : {}),
    },
    body: change ? JSON.stringify(change) : undefined,
  });
  const data = (await response.json()) as { plan?: TournamentPlanData; error?: string };
  if (!response.ok || !data.plan) throw new Error(data.error || "Could not load the tournament plan.");
  return data.plan;
}
