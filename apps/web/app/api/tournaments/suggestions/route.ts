import { GET as searchTournaments } from "@/app/api/tournaments/route";
import type { FoundTournament } from "@/lib/desiredTournaments";
import { matchesLocation, regionById } from "@/lib/regions";
import { findPlayerByUserId, getAuthUser } from "@/lib/supabaseAuth";
import {
  suggestionStates,
  suggestionTiers,
  tournamentSuggester,
  type SuggestedTournament,
  type SuggestionProfile,
} from "@/lib/tournamentSuggestions";
import type { BacklogPlayer } from "@/lib/playerBacklog";

type SearchResult = { tournaments: FoundTournament[]; page: number; hasMore: boolean; total: number; error?: string };

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  try {
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const user = token ? await getAuthUser(token) : null;
    if (!user) return Response.json({ error: "Log in to see suggested tournaments." }, { status: 401, headers });
    const player = await findPlayerByUserId(user.id);
    if (!player) return Response.json({ tournaments: [], profile: null }, { headers });

    const data = player.data as BacklogPlayer;
    const profile: SuggestionProfile = {
      hometown: data.hometown || "",
      region: data.region,
      division: data.division || "MA1",
      classification: data.classification,
      rating: data.rating || 0,
      country: data.country,
      pastTournaments: data.pastTournaments ?? [],
      upcomingTournaments: data.upcomingTournaments ?? [],
    };

    const query = new URL(request.url).searchParams;
    const selectedState = query.get("state") || regionById(query.get("region") ?? "")?.state || "";
    const states = selectedState ? [selectedState] : suggestionStates(profile);
    const preferred = suggestionTiers(profile);
    const base = new URLSearchParams();
    for (const key of ["q", "month", "classification"]) {
      const value = query.get(key);
      if (value) base.set(key, value);
    }

    async function load(params: URLSearchParams, page: number): Promise<SearchResult> {
      const next = new URLSearchParams(params);
      next.set("page", String(page));
      const response = await searchTournaments(new Request(new URL(`/api/tournaments?${next}`, request.url)));
      const result = (await response.json()) as SearchResult;
      if (!response.ok) throw new Error(result.error || "Could not load suggested tournaments.");
      return result;
    }

    async function collect(params: URLSearchParams, maxPages: number) {
      const first = await load(params, 0);
      const count = first.hasMore ? Math.min(maxPages, Math.ceil(first.total / 25)) : 1;
      const rest = await Promise.allSettled(
        Array.from({ length: Math.max(0, count - 1) }, (_, index) => load(params, index + 1)),
      );
      return [
        ...first.tournaments,
        ...rest.flatMap((result) => (result.status === "fulfilled" ? result.value.tournaments : [])),
      ];
    }

    const local = new URLSearchParams(base);
    if (states.length) local.set("state", states.join(","));
    const tier = query.get("tier") || preferred.join(",");
    if (tier) local.set("tier", tier);

    const bigTiers = Array.from(
      new Set((profile.pastTournaments ?? []).map((event) => event.tier || "").filter((value) => ["M", "NT", "ES"].includes(value))),
    ).filter((value) => !query.get("tier") || query.get("tier") === value);

    const nationwide = new URLSearchParams(base);
    nationwide.set("tier", bigTiers.join(","));

    // Look beyond the player's usual states for recurring events and larger tournaments.
    const extra: Promise<FoundTournament[]>[] = [];
    if (!selectedState && !query.get("city")) {
      if (bigTiers.length) extra.push(collect(nationwide, 2).catch(() => []));
      if (!query.get("q")) {
        const names = new Set<string>();
        const recent = (profile.pastTournaments ?? []).slice().sort((a, b) => (b.date || "").localeCompare(a.date || ""));
        for (const event of recent) {
          const name = event.name
            .replace(/\b(?:19|20)\d{2}\b/g, " ")
            .replace(/\([^)]*\)/g, " ")
            .replace(/\b(?:presented|sponsored|powered|driven)\s+by\b.*$/i, " ")
            .replace(/^.*?\bpresents\b/i, " ")
            .replace(/\s+-\s+.*$/, " ")
            .replace(/^the\s+/i, "")
            .replace(/\s+/g, " ")
            .trim();
          if (name.split(" ").length >= 2 && name.length <= 100) names.add(name);
          if (names.size >= 3) break;
        }
        for (const name of Array.from(names)) {
          const params = new URLSearchParams(base);
          params.set("q", name);
          extra.push(collect(params, 1).catch(() => []));
        }
      }
    }

    const localSearches = states.length > 1
      ? states.map((state) => {
          const params = new URLSearchParams(local);
          params.set("state", state);
          return params;
        })
      : [local];
    const groups = await Promise.all([
      ...localSearches.map((params) => collect(params, 5)),
      ...extra,
    ]);
    const unique = new Map<string, FoundTournament>();
    for (const event of groups.flat()) unique.set(event.id, event);

    const suggest = tournamentSuggester(profile);
    const tournaments: SuggestedTournament[] = [];
    for (const event of Array.from(unique.values())) {
      if (!matchesLocation(event.location, { region: query.get("region") ?? "", city: query.get("city") ?? "" })) continue;
      if (query.get("tier") && event.tier !== query.get("tier")) continue;
      if (query.get("classification") && event.classification !== query.get("classification")) continue;
      const suggestion = suggest(event);
      if (suggestion) tournaments.push({ ...event, suggestion });
    }
    tournaments.sort((a, b) => b.suggestion.score - a.suggestion.score || a.date.localeCompare(b.date));
    return Response.json({ tournaments, profile }, { headers });
  } catch {
    return Response.json({ error: "Could not load suggested tournaments. Try again." }, { status: 502, headers });
  }
}
