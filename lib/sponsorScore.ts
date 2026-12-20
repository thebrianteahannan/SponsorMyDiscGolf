import { EMPTY_FOLLOWERS, type PlayerProfile } from "@/lib/types";

export type SponsorScore = {
  total: number;
  skill: number;
  activity: number;
  reach: number;
  marketability: number;
  followers: number;
  label: string;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function socialCount(player: PlayerProfile) {
  return Object.values(player.socials).filter((url) => url.trim()).length;
}

export function totalFollowers(player: PlayerProfile) {
  const followers = player.socialFollowers ?? EMPTY_FOLLOWERS;
  return followers.instagram + followers.youtube + followers.tiktok + followers.facebook;
}

function skillScore(player: PlayerProfile) {
  const peak = Math.max(player.rating || 0, player.highestRating || 0);
  return clamp(((peak - 820) / 230) * 30, 0, 30);
}

function activityScore(player: PlayerProfile) {
  const events = clamp(player.tournamentsPlayedThisYear || 0, 0, 30) / 30 * 18;
  const upcoming = clamp(player.upcomingTournaments.length, 0, 5) / 5 * 7;
  return events + upcoming;
}

function reachScore(player: PlayerProfile) {
  const followers = totalFollowers(player);
  if (followers > 0) {
    return clamp((Math.log10(followers + 1) / Math.log10(250000)) * 30, 0, 30);
  }
  return clamp(socialCount(player) * 3, 0, 12);
}

function marketabilityScore(player: PlayerProfile) {
  const wins = (player.pastTournaments ?? []).filter(
    (event) => String(event.place ?? "").replace(/\D/g, "") === "1",
  ).length;
  return (
    (player.photoUrl.trim() ? 2 : 0) +
    (player.bio.trim().length >= 80 ? 2 : 0) +
    (player.videoUrls.length ? 3 : 0) +
    (player.socials.website.trim() ? 2 : 0) +
    clamp(player.accomplishments.length, 0, 4) +
    (wins ? 2 : 0)
  );
}

function scoreLabel(total: number) {
  if (total >= 85) return "Elite";
  if (total >= 70) return "Strong";
  if (total >= 55) return "Promising";
  return "Developing";
}

export function sponsorScore(player: PlayerProfile): SponsorScore {
  const skill = skillScore(player);
  const activity = activityScore(player);
  const reach = reachScore(player);
  const marketability = clamp(marketabilityScore(player), 0, 15);
  const total = Math.round(clamp(skill + activity + reach + marketability, 0, 100));
  return {
    total,
    skill: Math.round(skill),
    activity: Math.round(activity),
    reach: Math.round(reach),
    marketability: Math.round(marketability),
    followers: totalFollowers(player),
    label: scoreLabel(total),
  };
}
