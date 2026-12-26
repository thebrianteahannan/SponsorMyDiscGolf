import { formatFollowers } from "@/lib/format";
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

function careerStats(player: PlayerProfile) {
  let events = 0;
  let wins = 0;
  for (const text of [...(player.accomplishments ?? []), player.bio ?? ""]) {
    for (const match of text.matchAll(/\b(\d[\d,]*)\s+career\s+(?:PDGA\s+)?(events?|wins?)\b/gi)) {
      const value = Number(match[1].replace(/,/g, ""));
      if (match[2].toLowerCase().startsWith("event")) events = Math.max(events, value);
      else wins = Math.max(wins, value);
    }
  }
  return {
    events: Math.max(events, player.pastTournaments?.length ?? 0, player.tournamentsPlayedThisYear || 0),
    wins,
  };
}

function activityScore(player: PlayerProfile) {
  const year = player.tournamentsPlayedThisYear || 0;
  const upcoming = player.upcomingTournaments.length;
  const career = careerStats(player);
  const currentSeason = clamp(year, 0, 30) / 30 * 18 + clamp(upcoming, 0, 5) / 5 * 7;
  const withCareer =
    clamp(year, 0, 20) / 20 * 12 +
    clamp(career.events, 0, 100) / 100 * 10 +
    clamp(upcoming, 0, 3);
  return Math.max(currentSeason, withCareer);
}

function reachScore(player: PlayerProfile) {
  const followers = totalFollowers(player);
  if (followers > 0) {
    const unknown = (["instagram", "youtube", "tiktok", "facebook"] as const).filter(
      (network) => player.socials[network]?.trim() && !(player.socialFollowers?.[network] ?? 0),
    ).length;
    return clamp((Math.log10(followers + 1) / Math.log10(250000)) * 30 + unknown * 3, 0, 30);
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
    (player.socials.website.trim() ? 2 : 0) +
    clamp(player.accomplishments.length, 0, 4) +
    (wins || careerStats(player).wins ? 2 : 0)
  );
}

function scoreLabel(total: number, player: PlayerProfile) {
  const peak = Math.max(player.rating || 0, player.highestRating || 0);
  const career = careerStats(player);
  if (total >= 80 || (peak >= 1030 && totalFollowers(player) >= 100000)) return "Elite";
  if (total >= 60) return "Strong";
  if (career.events >= 50 || career.wins >= 5 || peak >= 1000) return "Established";
  if (total >= 35) return "Promising";
  if (peak >= 900) return "Competitive";
  if (!peak && !career.events && !socialCount(player)) return "Limited data";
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
    label: scoreLabel(total, player),
  };
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function sponsorScoreNotes(player: PlayerProfile) {
  const peak = Math.max(player.rating || 0, player.highestRating || 0);
  const events = player.tournamentsPlayedThisYear || 0;
  const upcoming = player.upcomingTournaments.length;
  const followers = totalFollowers(player);
  const socials = socialCount(player);
  const wins = (player.pastTournaments ?? []).filter(
    (event) => String(event.place ?? "").replace(/\D/g, "") === "1",
  ).length;
  const marketBits = [
    player.photoUrl.trim() ? "a photo" : "",
    player.bio.trim().length >= 80 ? "a full bio" : "",
    player.socials.website.trim() ? "a website" : "",
    player.accomplishments.length ? plural(player.accomplishments.length, "accomplishment") : "",
    wins ? plural(wins, "win") : "",
  ].filter(Boolean);

  return {
    skill: peak ? `Based on a ${peak} ${player.highestRating && player.highestRating > player.rating ? "career-high" : "PDGA"} rating.` : "No PDGA rating yet.",
    activity: `${plural(events, "tournament")} this year, ${plural(careerStats(player).events, "career event")}, and ${plural(upcoming, "upcoming event")}.`,
    reach: followers
      ? `${formatFollowers(followers)} followers across social accounts.`
      : socials
        ? `${plural(socials, "social account")} listed, with no follower counts yet.`
        : "No social accounts or follower counts yet.",
    marketability: marketBits.length
      ? `Includes ${
          marketBits.length === 1
            ? marketBits[0]
            : `${marketBits.slice(0, -1).join(", ")} and ${marketBits.at(-1)}`
        }.`
      : "No photo, bio, website, accomplishments, or wins yet.",
  };
}

export function sponsorScoreTips(player: PlayerProfile) {
  const peak = Math.max(player.rating || 0, player.highestRating || 0);
  const events = player.tournamentsPlayedThisYear || 0;
  const upcoming = player.upcomingTournaments.length;
  const followers = totalFollowers(player);
  const missingSocials = (["facebook", "instagram", "youtube", "tiktok"] as const).filter(
    (network) => !player.socials[network]?.trim(),
  );
  const marketability = [
    player.photoUrl.trim() ? "" : "Add a profile photo for 2 points.",
    player.bio.trim().length >= 80 ? "" : "Write a bio of at least 80 characters for 2 points.",
    player.socials.website.trim() ? "" : "Add a website for 2 points.",
    player.accomplishments.length >= 4
      ? ""
      : `List accomplishments. Each one is a point, up to 4. You have ${player.accomplishments.length}.`,
    (player.pastTournaments ?? []).some((event) => String(event.place ?? "").replace(/\D/g, "") === "1")
      ? ""
      : "A recorded 1st-place finish adds 2 points.",
  ].filter(Boolean);

  return {
    skill: [
      "Skill uses the higher of your current rating and career-high, up to 30 points.",
      peak >= 1050
        ? "A 1050 peak already fills this category."
        : `Playing rated rounds that raise your rating improves this. It is based on ${peak || "no rating yet"}.`,
    ],
    activity: [
      "Activity is worth up to 25 points, based on tournaments this year, career events, and upcoming events.",
      events >= 30
        ? "30 events this year already fill the tournament part."
        : `Play more tournaments this year. You have ${events}.`,
      upcoming >= 5
        ? "Five upcoming events already fill that part."
        : `Add upcoming tournaments. You have ${upcoming}.`,
    ],
    reach: [
      "Reach uses followers on Facebook, Instagram, YouTube, and TikTok, up to 30 points. Listed accounts without follower counts also add credit.",
      followers >= 250000
        ? "About 250,000 followers already fills this category."
        : `You have ${formatFollowers(followers)} followers. Growing that total raises this score.`,
      missingSocials.length
        ? `Add ${missingSocials.join(", ")} so those followers can count.`
        : "All four social networks are listed.",
    ],
    marketability: marketability.length
      ? ["Marketability is worth up to 15 points.", ...marketability]
      : ["Marketability is worth up to 15 points.", "Photo, bio, website, accomplishments, and a win are already covered."],
  };
}
