import { backlogToProfile, listAllRankPlayers, listStatePlayers, type BacklogPlayer } from "@/lib/playerBacklog";
import { sponsorScore, totalFollowers } from "@/lib/sponsorScore";
import type { PlayerFilters, PlayerProfile } from "@/lib/types";
import { US_STATES } from "@/lib/usStates";
import { locationRegion } from "@/lib/regions";

export type PlayerSort = "ranking" | "rating" | "followers";

export function hometownParts(hometown: string) {
  const parts = hometown.trim().split(",").map((part) => part.trim()).filter(Boolean);
  const stateFrom = (value: string) => {
    const match = US_STATES.find(
      (state) => state.abbr.toLowerCase() === value.toLowerCase() || state.name.toLowerCase() === value.toLowerCase(),
    );
    return match?.abbr ?? (/^[a-z]{2}$/i.test(value) ? value.toUpperCase() : "");
  };
  if (parts.length <= 1) {
    const only = parts[0] ?? "";
    return { city: stateFrom(only) ? "" : only, state: stateFrom(only) };
  }
  const stateRaw = parts[parts.length - 1] ?? "";
  return { city: parts.slice(0, -1).join(", "), state: stateFrom(stateRaw) || stateRaw.toUpperCase() };
}

function sortPlayers(players: PlayerProfile[], sortBy: PlayerSort) {
  const ranked = [...players].sort((a, b) => sponsorScore(b).total - sponsorScore(a).total || b.rating - a.rating);
  if (sortBy === "rating") {
    return ranked.sort((a, b) => b.rating - a.rating || sponsorScore(b).total - sponsorScore(a).total);
  }
  if (sortBy === "followers") {
    return ranked.sort((a, b) => totalFollowers(b) - totalFollowers(a) || sponsorScore(b).total - sponsorScore(a).total);
  }
  return ranked;
}

export function matchesFilters(player: PlayerProfile, filters: PlayerFilters) {
  const location = filters.location.trim().toLowerCase();
  const city = filters.city.trim().toLowerCase();
  const state = filters.state.trim().toUpperCase();
  const minRating = Number(filters.minRating);
  const minTournaments = Number(filters.minTournaments);
  const place = hometownParts(player.hometown);
  if (filters.division && player.division !== filters.division) return false;
  if (location && !player.hometown.toLowerCase().includes(location) && !(locationRegion(player.hometown, player.region)?.name.toLowerCase().includes(location))) return false;
  if (filters.region && locationRegion(player.hometown, player.region)?.id !== filters.region) return false;
  if (city && place.city.toLowerCase() !== city) return false;
  if (state && place.state !== state) return false;
  if (filters.minRating && player.rating < minRating) return false;
  if (filters.minTournaments && player.tournamentsPlayedThisYear < minTournaments) return false;
  return true;
}

export async function ranksForSearch(players: BacklogPlayer[], filters: PlayerFilters, sortBy: PlayerSort) {
  const universe = (filters.state ? await listStatePlayers(filters.state) : await listAllRankPlayers()).map(
    backlogToProfile,
  );
  const ranked = sortPlayers(universe.filter((player) => matchesFilters(player, filters)), sortBy);
  const ranks: Record<string, number> = {};
  ranked.forEach((player, index) => {
    ranks[player.slug] = index + 1;
  });
  const wanted = new Set(players.map((player) => player.slug));
  return Object.fromEntries(Object.entries(ranks).filter(([slug]) => wanted.has(slug)));
}
