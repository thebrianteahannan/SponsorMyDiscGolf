import { pointsFactor, PRO_WORLDS_2027 } from "@/lib/worldsCriteria";
import { remainingPlayRecipes, typicalFinish } from "@/lib/worldsPlan";
import { qualifyYear, worldsTracks, type WorldsTrack } from "@/lib/worldsQualify";
import type { PastTournament, PlayerProfile } from "@/lib/types";

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function daysRemaining(year: number, now: Date) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const end = Date.UTC(year, 11, 31);
  return Math.max(0, Math.round((end - today) / 86400000) + 1);
}

function historyFor(player: PlayerProfile, year: number) {
  return (player.pastTournaments ?? []).filter((event) => {
    const eventYear = Number(event.date.slice(0, 4));
    return eventYear >= year - 1 && eventYear <= year;
  });
}

function pointsPerEvent(history: PastTournament[], division: string, tier: "A" | "B") {
  const { typicalBeaten } = typicalFinish(history, division);
  return Math.max(1, pointsFactor(division, tier) * typicalBeaten);
}

function ratingGain(days: number, player: PlayerProfile, needed: number) {
  if (days <= 0) return 0;
  const base = Math.max(2, Math.round((days / 365) * 35));
  const rating = player.rating || 0;
  const reachedBefore = (player.highestRating ?? 0) >= rating + needed;
  return reachedBefore ? base + Math.round((days / 365) * 10) : base;
}

function openRegistrationNote(player: PlayerProfile, track: WorldsTrack) {
  if (!track.id.startsWith("pro-")) return "";
  const female = track.division === "FPO";
  const open = female ? PRO_WORLDS_2027.fpo.open : PRO_WORLDS_2027.mpo.open;
  return (player.rating || 0) >= open
    ? `Open registration may still be available, since the current rating meets the ${open} open registration requirement.`
    : "";
}

function missingRequirements(track: WorldsTrack) {
  const missing: string[] = [];
  if (track.eventsNeeded > 0) missing.push(plural(track.eventsNeeded, "more event"));
  if (track.id.startsWith("pro-")) {
    if (track.ratingNeeded) missing.push(plural(track.ratingNeeded, "rating point"));
  } else if (track.id.startsWith("am-")) {
    if (track.pointsNeeded && track.ratingNeeded) {
      missing.push(`${plural(track.pointsNeeded, "point")} or ${plural(track.ratingNeeded, "rating point")}`);
    }
  } else if (track.pointsNeeded) {
    missing.push(plural(track.pointsNeeded, "point"));
  }
  return missing;
}

function joinRequirements(items: string[]) {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function assessCurrent(player: PlayerProfile, track: WorldsTrack, now: Date): WorldsTrack {
  if (track.qualified) return track;
  const days = daysRemaining(track.qualifyingYear, now);
  const history = historyFor(player, track.qualifyingYear);
  const division = track.division || player.division;
  const capacity = days === 0 ? 0 : Math.ceil(days / 7);
  const eventsPossible = track.eventsNeeded <= capacity;
  const pointsPossible =
    (track.pointsNeeded ?? 0) <= capacity * pointsPerEvent(history, division, "A");

  // Pro Worlds invitations use the February ratings update after the qualifying season.
  let ratingDays = days;
  if (track.id.startsWith("pro-") && days > 0) ratingDays = days + 31;
  if (track.id.startsWith("pro-") && days === 0 && now.getFullYear() === track.worldsYear && now.getMonth() === 0) {
    ratingDays = 31 - now.getDate() + 1;
  }
  const ratingNeeded = track.ratingNeeded ?? 0;
  const ratingPossible = ratingNeeded <= ratingGain(ratingDays, player, ratingNeeded);

  let possible = eventsPossible;
  if (track.id.startsWith("pro-")) possible = possible && ratingPossible;
  else if (track.id.startsWith("am-")) possible = possible && (pointsPossible || ratingPossible);
  else possible = possible && pointsPossible;

  if (possible) return track;

  const closed = days === 0;
  const late = days <= 92;
  const missing = joinRequirements(missingRequirements(track));
  const note = openRegistrationNote(player, track);
  return {
    ...track,
    outlook: closed ? "missed" : late ? "out-of-reach" : "unlikely",
    summary: closed
      ? `Did not qualify for ${track.title}. The ${track.qualifyingYear} qualifying season has ended${missing ? `, still needing ${missing}` : ""}.`
      : late
        ? `${track.title} is out of reach. With ${plural(days, "day")} left in ${track.qualifyingYear}, there isn't enough time to make up ${missing}.`
        : `${track.title} is unlikely to be a realistic goal. Qualifying would still require ${missing}.`,
    recipes: [],
    ratingAdvice: [],
    pointsNeeded: undefined,
    ratingNeeded: undefined,
    notes: [
      ...track.notes.filter((line) => !line.includes("Use the next season track")),
      ...(note ? [note] : []),
    ],
  };
}

function assessFuture(player: PlayerProfile, track: WorldsTrack, now: Date): WorldsTrack {
  const history = historyFor(player, now.getFullYear());
  const division = track.division || player.division;
  const days = 365;
  const ratingNeeded = track.ratingNeeded ?? 0;
  const pointsNeeded = track.pointsNeeded ?? 0;
  const ratingReasonable = ratingNeeded <= ratingGain(days, player, ratingNeeded);
  const recipes = track.pointsNeeded == null
    ? []
    : remainingPlayRecipes({
        pointsNeeded,
        eventsNeeded: track.eventsNeeded,
        division,
        events: history,
      });
  const estimatedEvents = Math.max(
    track.eventsNeeded,
    Math.ceil(pointsNeeded / pointsPerEvent(history, division, "A")),
  );
  const pointsReasonable = track.pointsNeeded != null && estimatedEvents <= 24;
  const pro = track.id.startsWith("pro-");
  const amateur = track.id.startsWith("am-");
  const reasonable = pro ? ratingReasonable : amateur ? pointsReasonable || ratingReasonable : pointsReasonable;
  const notes = [
    ...track.notes.filter((line) => !line.startsWith("Pro Worlds uses")),
    `Projection based on the 2027 Worlds criteria and the current rating. PDGA may change the ${track.worldsYear} requirements.`,
  ];

  const base: WorldsTrack = {
    ...track,
    projected: true,
    outlook: reasonable ? "reasonable" : "unlikely",
    recipes: [],
    ratingAdvice: [],
    notes,
  };

  if (!reasonable) {
    const reason = pro
      ? `An invitation would require raising the rating from ${player.rating || "n/a"} to ${(player.rating || 0) + ratingNeeded}, a gain of ${ratingNeeded} points.`
      : amateur
        ? `Qualifying would require about ${estimatedEvents} A-tier events or a rating gain of ${ratingNeeded} points.`
        : `Earning ${pointsNeeded} points would require about ${estimatedEvents} A-tier events.`;
    return {
      ...base,
      summary: `${track.title} is unlikely to be a realistic goal. ${reason}`,
    };
  }

  const ratingAdvice: string[] = [];
  let plan = recipes;
  if (pro || (amateur && ratingReasonable && ratingNeeded === 0)) {
    plan = [];
    ratingAdvice.push(`Play at least 3 PDGA events in ${track.qualifyingYear}.`);
    const target = (player.rating || 0) + ratingNeeded;
    ratingAdvice.push(
      ratingNeeded > 0
        ? `Raise your rating by ${plural(ratingNeeded, "point")}, from ${player.rating || "n/a"} to ${target}, before the ${track.worldsYear} invitations are determined.`
        : "Maintain a rating that meets the qualifying requirement.",
    );
  } else if (amateur && ratingReasonable) {
    ratingAdvice.push(
      `Another option is to play at least 3 PDGA events in ${track.qualifyingYear} and raise your rating by ${plural(ratingNeeded, "point")} to ${(player.rating || 0) + ratingNeeded}.`,
    );
  }

  if (amateur && !pointsReasonable && ratingReasonable && ratingNeeded > 0) {
    plan = [];
    ratingAdvice.splice(
      0,
      ratingAdvice.length,
      `Play at least 3 PDGA events in ${track.qualifyingYear}.`,
      `Raise your rating by ${plural(ratingNeeded, "point")} to ${(player.rating || 0) + ratingNeeded}.`,
    );
  }

  return {
    ...base,
    summary: `${track.title} is a reasonable goal. Qualification is based on the ${track.qualifyingYear} season.`,
    recipes: plan,
    ratingAdvice,
  };
}

export function worldsOutlook(player: PlayerProfile, now = new Date()): WorldsTrack[] {
  const current = worldsTracks(player, now).map((track) => assessCurrent(player, track, now));
  if (!current.length) return [];
  const year = now.getFullYear();
  const future = qualifyYear(player, year + 1, year + 2, now, true).map((track) => assessFuture(player, track, now));
  return [...current, ...future];
}
