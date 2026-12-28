import { backlogToProfile } from "@/lib/playerBacklog";
import { featuredCategory } from "@/lib/featuredTypes";
import { rowToBacklog, type PlayerRow } from "@/lib/playerMap";
import { hometownParts, matchesFilters, type PlayerSort } from "@/lib/playerRank";
import { sponsorScore, totalFollowers } from "@/lib/sponsorScore";
import { supabaseRest } from "@/lib/supabaseRest";
import { PLAYER_CACHE_MS, playerQueryCachedAt } from "@/lib/playerQueryCache";
import type { PlayerFilters, PlayerProfile } from "@/lib/types";
import { stateFromHometown } from "@/lib/usStates";
import { matchesLocation } from "@/lib/regions";
import { locationRegion } from "@/lib/regions";

type Entry = {
  profile: PlayerProfile;
  text: string;
  state: string;
  city: string;
  rankState: string;
  score: number;
  followers: number;
};

type Cache = {
  entries: Map<string, Entry> | null;
  at: number;
  loading: Promise<void> | null;
  writes: Map<string, PlayerRow>;
  sorted: Map<PlayerSort, Entry[]>;
  ranks: Map<string, Map<string, number>>;
};

const REFRESH_MS = PLAYER_CACHE_MS;
const globalCache = globalThis as typeof globalThis & { __adminPlayerSearch?: Cache };
const cache: Cache = (globalCache.__adminPlayerSearch ??= {
  entries: null,
  at: 0,
  loading: null,
  writes: new Map(),
  sorted: new Map(),
  ranks: new Map(),
});

function makeEntry(row: PlayerRow): Entry | null {
  const player = rowToBacklog(row);
  if (!player.name) return null;
  const profile = backlogToProfile(player);
  const place = hometownParts(profile.hometown ?? "");
  // Preserve the ranking previously calculated from the lightweight player list.
  const rankingProfile: PlayerProfile = {
    ...profile,
    rating: Number(player.rating) || 0,
    tournamentsPlayedThisYear: Number(player.tournamentsPlayedThisYear) || 0,
    upcomingTournaments: player.upcomingTournaments ?? [],
    pastTournaments: player.pastTournaments ?? [],
    accomplishments: [],
  };
  return {
    profile,
    text: [player.name, player.hometown ?? "", locationRegion(player.hometown, player.region)?.name ?? "", player.bio ?? "", player.pdgaNumber]
      .map((value) => String(value).toLowerCase())
      .join("\u0000"),
    state: stateFromHometown(player.hometown ?? ""),
    city: place.city.toLowerCase(),
    rankState: place.state,
    score: sponsorScore(rankingProfile).total,
    followers: totalFollowers(profile),
  };
}

function applyWrite(entries: Map<string, Entry>, row: PlayerRow) {
  const entry = makeEntry(row);
  if (entry) entries.set(row.pdga_number, entry);
  else entries.delete(row.pdga_number);
}

function updateAdminPlayerSearch(body: unknown) {
  if (!cache.entries && !cache.loading) return;
  if (typeof body !== "string") {
    cache.at = 0;
    return;
  }
  try {
    const parsed = JSON.parse(body) as PlayerRow | PlayerRow[];
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    for (const row of rows) {
      if (!row?.pdga_number || !row.data) continue;
      if (cache.loading) cache.writes.set(row.pdga_number, row);
      if (cache.entries) applyWrite(cache.entries, row);
    }
    cache.sorted.clear();
    cache.ranks.clear();
  } catch {
    cache.at = 0;
  }
}

(globalThis as typeof globalThis & {
  __updateAdminPlayerSearch?: (body: unknown) => void;
}).__updateAdminPlayerSearch = updateAdminPlayerSearch;

function refresh(): Promise<void> {
  if (cache.loading) return cache.loading;
  cache.writes.clear();
  cache.loading = (async () => {
    const entries = new Map<string, Entry>();
    for (let offset = 0; ; offset += 10000) {
      const pages = await Promise.all(
        Array.from({ length: 10 }, (_, index) =>
          supabaseRest<PlayerRow[]>(
            `/rest/v1/players?select=pdga_number,slug,user_id,email,has_profile,complete,socials_searched,data,updated_at&order=pdga_number.asc&limit=1000&offset=${offset + index * 1000}`,
          ),
        ),
      );
      let done = false;
      for (const page of pages) {
        for (const row of page ?? []) {
          const entry = makeEntry(row);
          if (entry) entries.set(row.pdga_number, entry);
        }
        if (!page || page.length < 1000) done = true;
      }
      if (done) break;
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    for (const row of cache.writes.values()) applyWrite(entries, row);
    cache.writes.clear();
    cache.entries = entries;
    const cachedAt = playerQueryCachedAt(
      "/rest/v1/players?select=pdga_number,slug,user_id,email,has_profile,complete,socials_searched,data,updated_at&order=pdga_number.asc&limit=1000&offset=0",
    ) ?? Date.now();
    cache.at = Date.now() - cachedAt < REFRESH_MS ? cachedAt : Date.now() - REFRESH_MS + 60 * 60 * 1000;
    cache.sorted.clear();
    cache.ranks.clear();
    getRanks(entries, null, "ranking");
  })().finally(() => {
    cache.loading = null;
  });
  return cache.loading;
}

function getRanks(entries: Map<string, Entry>, filters: PlayerFilters | null, sortBy: PlayerSort) {
  const key = JSON.stringify([
    sortBy,
    filters?.state ?? "",
    filters?.city ?? "",
    filters?.region ?? "",
    filters?.division ?? "",
    filters?.minTournaments ?? "",
    filters?.location ?? "",
    filters?.minRating ?? "",
  ]);
  const existing = cache.ranks.get(key);
  if (existing) return existing;

  let sorted = cache.sorted.get(sortBy);
  if (!sorted) {
    sorted = [...entries.values()].sort((a, b) => {
      const ranking =
        b.score - a.score || (Number(b.profile.rating) || 0) - (Number(a.profile.rating) || 0);
      if (sortBy === "rating") {
        return (Number(b.profile.rating) || 0) - (Number(a.profile.rating) || 0) || b.score - a.score;
      }
      if (sortBy === "followers") return b.followers - a.followers || b.score - a.score;
      return ranking;
    });
    cache.sorted.set(sortBy, sorted);
  }

  const ranks = new Map<string, number>();
  let rank = 0;
  for (const entry of sorted) {
    if (filters) {
      if (filters.state && entry.state !== filters.state) continue;
      if (filters.division && entry.profile.division !== filters.division) continue;
      if (filters.city.trim() && entry.city !== filters.city.trim().toLowerCase()) continue;
      if (filters.region && locationRegion(entry.profile.hometown, entry.profile.region)?.id !== filters.region) continue;
      if (filters.state && entry.rankState !== filters.state.trim().toUpperCase()) continue;
      if (filters.minTournaments && (Number(entry.profile.tournamentsPlayedThisYear) || 0) < Number(filters.minTournaments)) continue;
      if ((filters.location.trim() || filters.minRating) && !matchesFilters(entry.profile, filters)) continue;
    }
    ranks.set(entry.profile.slug, ++rank);
  }
  if (cache.ranks.size >= 12) {
    const first = cache.ranks.keys().next().value;
    if (first !== undefined) cache.ranks.delete(first);
  }
  cache.ranks.set(key, ranks);
  return ranks;
}

export function warmAdminPlayerSearch() {
  if (!cache.loading && (!cache.entries || Date.now() - cache.at >= REFRESH_MS)) {
    void refresh().catch((error) => {
      cache.at = Date.now() - REFRESH_MS + 60 * 60 * 1000;
      console.error("Could not refresh admin player search:", error);
    });
  }
}

export async function localFeaturedPlayers(filters: { state: string; region: string; city: string }) {
  if (!cache.entries) await refresh();
  else warmAdminPlayerSearch();
  const players: PlayerProfile[] = [];
  for (const entry of cache.entries!.values()) {
    if (!entry.state) continue;
    if (entry.profile.id && !entry.profile.id.startsWith("pdga-") && !entry.profile.hasProfile) continue;
    if (matchesLocation(entry.profile.hometown, filters, entry.profile.region)) players.push(entry.profile);
  }
  return players;
}

export async function featuredFallbackPlayers() {
  if (!cache.entries) await refresh();
  const states = new Map<string, PlayerProfile[]>();
  for (const entry of cache.entries!.values()) {
    if (!entry.state) continue;
    const category = featuredCategory(entry.profile.division);
    if (!category) continue;
    const key = `${entry.state}-${category}`;
    const list = states.get(key) ?? [];
    list.push(entry.profile);
    list.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    if (list.length > 10) list.length = 10;
    states.set(key, list);
  }
  return [...states.values()].flat();
}

export function adminSearchNeedle(query: string) {
  return query.trim().replace(/[%_,.()]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
}

export async function searchAdminPlayers(state: string, query: string, filters: PlayerFilters, sortBy: PlayerSort) {
  if (!cache.entries) await refresh();
  else warmAdminPlayerSearch();

  const entries = cache.entries!;
  const needle = adminSearchNeedle(query);
  const players: PlayerProfile[] = [];
  for (const entry of entries.values()) {
    if (state && entry.state !== state) continue;
    if (entry.text.includes(needle)) {
      players.push(entry.profile);
      if (players.length >= 200) break;
    }
  }
  const allRanks = getRanks(entries, filters, sortBy);
  const ranks: Record<string, number> = {};
  for (const player of players) {
    const rank = allRanks.get(player.slug);
    if (rank !== undefined) ranks[player.slug] = rank;
  }
  return { players, ranks };
}
