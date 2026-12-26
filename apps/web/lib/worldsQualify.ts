import {
  AM_WORLDS_2027,
  JUNIOR_AUTO_2027,
  JUNIOR_POINTS_2027,
  MASTERS_AUTO_2027,
  MASTERS_POINTS_2027,
  MIN_EVENTS,
  PRO_WORLDS_2027,
  juniorDivision,
  mastersDivision,
} from "@/lib/worldsCriteria";
import { ratingPlayAdvice, remainingPlayRecipes, type PlayRecipe } from "@/lib/worldsPlan";
import type { PastTournament, PlayerProfile, SeasonPoints } from "@/lib/types";

export type WorldsTrack = {
  id: string;
  title: string;
  worldsYear: number;
  qualifyingYear: number;
  qualified: boolean;
  seasonClosed: boolean;
  summary: string;
  eventsPlayed: number;
  eventsNeeded: number;
  points?: number;
  pointsNeeded?: number;
  rating?: number;
  ratingNeeded?: number;
  notes: string[];
  recipes: PlayRecipe[];
  ratingAdvice: string[];
  division?: string;
  outlook?: "missed" | "out-of-reach" | "reasonable" | "unlikely";
  projected?: boolean;
};

type AgeGuess = {
  female: boolean;
  pro: boolean;
  mastersFloor: number;
  juniorCap: number;
  unknown: boolean;
};

function yearEvents(player: PlayerProfile, year: number) {
  return (player.pastTournaments ?? []).filter((event) => event.date.startsWith(`${year}-`));
}

function seasonForYear(player: PlayerProfile, year: number): SeasonPoints | undefined {
  if (player.seasonPoints?.year === year) return player.seasonPoints;
  if (player.previousSeasonPoints?.year === year) return player.previousSeasonPoints;
  return undefined;
}

function uniqueDivisions(values: string[]) {
  return [...new Set(values.map((value) => value.toUpperCase()).filter(Boolean))];
}

function divisionsPlayed(player: PlayerProfile, year: number) {
  const fromSeason = seasonForYear(player, year)?.byDivision.map((row) => row.division) ?? [];
  const fromEvents = yearEvents(player, year).map((event) => event.division || "");
  return uniqueDivisions([...fromSeason, ...fromEvents]);
}

function knownDivisions(player: PlayerProfile) {
  const fromSeasons = [
    ...(player.seasonPoints?.byDivision ?? []),
    ...(player.previousSeasonPoints?.byDivision ?? []),
  ].map((row) => row.division);
  const fromEvents = (player.pastTournaments ?? []).map((event) => event.division || "");
  return uniqueDivisions([...fromSeasons, ...fromEvents]);
}

function mastersAge(division: string) {
  const match = division.match(/^(?:MA|FA|MP|FP)(\d{2})$/);
  return match ? Number(match[1]) : 0;
}

function juniorAge(division: string) {
  const match = division.match(/^(?:MJ|FJ)(\d{2})$/);
  return match ? Number(match[1]) : 0;
}

function inferAge(player: PlayerProfile, year: number): AgeGuess {
  const yearDivisions = divisionsPlayed(player, year);
  const historyDivisions = knownDivisions(player);
  const female =
    yearDivisions.some((division) => division.startsWith("F")) ||
    historyDivisions.some((division) => division.startsWith("F")) ||
    player.division.startsWith("F");
  const pro = /professional/i.test(player.classification ?? "") || player.division === "MPO" || player.division === "FPO";
  const mastersFloor = Math.max(0, ...historyDivisions.map(mastersAge));
  const juniorCaps = yearDivisions.map(juniorAge).filter(Boolean);
  const juniorCap = mastersFloor ? 0 : juniorCaps.length ? Math.min(...juniorCaps) : 0;
  return {
    female,
    pro,
    mastersFloor,
    juniorCap,
    unknown: !mastersFloor && !juniorCap,
  };
}

function countryKind(player: PlayerProfile) {
  const country = (player.country || player.hometown || "").toLowerCase();
  if (country.includes("canada")) return "canada";
  if (country.includes("united states") || /,\s*[A-Z]{2}$/.test(player.hometown)) return "us";
  if (country) return "international";
  return "us";
}

function classPoints(player: PlayerProfile, year: number, pro: boolean) {
  const season = seasonForYear(player, year);
  if (season) return pro ? season.proTotal : season.amateurTotal;
  return yearEvents(player, year)
    .filter((event) => {
      const division = (event.division || "").toUpperCase();
      const eventPro = /^(MPO|FPO|MP|FP)/.test(division);
      return pro ? eventPro : !eventPro;
    })
    .reduce((sum, event) => sum + (event.points ?? 0), 0);
}

function divisionPoints(player: PlayerProfile, year: number, division: string) {
  const season = seasonForYear(player, year);
  const row = season?.byDivision.find((item) => item.division === division);
  if (row) return row.points;
  return yearEvents(player, year)
    .filter((event) => (event.division || "").toUpperCase() === division)
    .reduce((sum, event) => sum + (event.points ?? 0), 0);
}

function eventCount(player: PlayerProfile, year: number) {
  const events = yearEvents(player, year);
  if (events.length) return new Set(events.map((event) => `${event.name}|${event.date}`)).size;
  const season = seasonForYear(player, year);
  return season?.byDivision.reduce((sum, row) => sum + row.events, 0) ?? 0;
}

function usualDivision(player: PlayerProfile, year: number, fallback: string) {
  const counts = new Map<string, number>();
  for (const event of yearEvents(player, year)) {
    const division = (event.division || "").toUpperCase();
    if (!division) continue;
    counts.set(division, (counts.get(division) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || fallback;
}

function membershipNote(player: PlayerProfile) {
  const status = player.membershipStatus ?? "";
  if (!status) return "Membership status is not loaded yet.";
  if (/current/i.test(status)) return "";
  return `PDGA membership status: ${status}.`;
}

function ratingTarget(female: boolean) {
  return female ? PRO_WORLDS_2027.fpo : PRO_WORLDS_2027.mpo;
}

function amRatingTarget(female: boolean, country: string) {
  const row = female ? AM_WORLDS_2027.fa1 : AM_WORLDS_2027.ma1;
  if (country === "canada") return row.canada;
  if (country === "international") return row.international;
  return row.us;
}

function baseTrack(
  partial: Omit<WorldsTrack, "recipes" | "ratingAdvice" | "eventsNeeded"> & { eventsNeeded?: number },
  events: PastTournament[],
  division: string,
): WorldsTrack {
  const eventsNeeded = Math.max(0, MIN_EVENTS - partial.eventsPlayed);
  const recipes =
    partial.qualified || partial.pointsNeeded == null
      ? []
      : remainingPlayRecipes({
          pointsNeeded: partial.pointsNeeded ?? 0,
          eventsNeeded,
          division,
          events,
        });
  const ratingAdvice =
    partial.qualified || partial.ratingNeeded == null
      ? []
      : ratingPlayAdvice(eventsNeeded, partial.ratingNeeded, partial.worldsYear);
  return { ...partial, division, eventsNeeded, recipes, ratingAdvice };
}

export function qualifyYear(
  player: PlayerProfile,
  qualifyingYear: number,
  worldsYear: number,
  now: Date,
  projection = false,
): WorldsTrack[] {
  const tracks: WorldsTrack[] = [];
  const history = projection
    ? (player.pastTournaments ?? []).filter((event) => Number(event.date.slice(0, 4)) <= now.getFullYear())
    : [];
  let ageYear = qualifyingYear;
  if (projection) {
    ageYear = divisionsPlayed(player, qualifyingYear - 1).length
      ? qualifyingYear - 1
      : Math.max(0, ...history.map((event) => Number(event.date.slice(0, 4)))) || qualifyingYear - 1;
  }
  const age = inferAge(player, ageYear);
  const country = countryKind(player);
  const events = projection
    ? history.filter((event) => Number(event.date.slice(0, 4)) >= now.getFullYear() - 1)
    : yearEvents(player, qualifyingYear);
  const played = projection ? 0 : eventCount(player, qualifyingYear);
  const divisionFor = (fallback: string) => {
    if (!projection) return usualDivision(player, qualifyingYear, fallback);
    const years = Array.from(new Set(history.map((event) => Number(event.date.slice(0, 4))))).sort((a, b) => b - a);
    for (const year of years) {
      const division = usualDivision(player, year, "");
      if (division) return division;
    }
    return fallback;
  };
  const seasonClosed = qualifyingYear < now.getFullYear();
  const memberNote = membershipNote(player);
  const notesBase = [
    memberNote,
    "This is an estimate from PDGA points and rating. The official invite list is the PDGA list.",
    "Some US states add extra invites to reach 10% of eligible players.",
  ].filter(Boolean);

  if (age.pro) {
    const target = ratingTarget(age.female);
    const ratingNeeded = Math.max(0, target.tier5 - (player.rating || 0));
    const qualified = played >= MIN_EVENTS && (player.rating || 0) >= target.tier5;
    const open = (player.rating || 0) >= target.open;
    tracks.push(
      baseTrack(
        {
          id: `pro-${worldsYear}`,
          title: `${worldsYear} Pro Worlds`,
          worldsYear,
          qualifyingYear,
          qualified,
          seasonClosed,
          summary: qualified
            ? `Current rating ${player.rating} meets the ${target.tier5} invite line.`
            : open
              ? `Current rating ${player.rating} is below the ${target.tier5} invite line, but meets ${target.open} open registration.`
              : `Need rating ${target.tier5} for an invite, or ${target.open} for open registration.`,
          eventsPlayed: played,
          rating: player.rating,
          ratingNeeded: Math.max(0, target.tier5 - (player.rating || 0)),
          notes: [
            ...notesBase,
            "Pro Worlds uses the February ratings update. This tracker uses the current rating as a stand-in.",
          ].filter(Boolean),
        },
        events,
        age.female ? "FPO" : "MPO",
      ),
    );
  }

  if (!age.pro) {
    const division = age.female ? "FA1" : "MA1";
    const pointsNeededTotal = age.female ? AM_WORLDS_2027.fa1.points : AM_WORLDS_2027.ma1.points;
    const ratingLine = amRatingTarget(age.female, country);
    const allAmPoints = classPoints(player, qualifyingYear, false);
    const divisionAmPoints = divisionPoints(player, qualifyingYear, division);
    const primaryAge = age.unknown || (!age.mastersFloor && !age.juniorCap);
    const points = primaryAge ? allAmPoints : divisionAmPoints;
    const auto = primaryAge && (country === "canada" || country === "international");
    const ratingInvite = (player.rating || 0) >= ratingLine;
    const pointsInvite = country === "us" && points >= pointsNeededTotal;
    const qualified = played >= MIN_EVENTS && (auto || ratingInvite || pointsInvite);
    tracks.push(
      baseTrack(
        {
          id: `am-${worldsYear}`,
          title: `${worldsYear} Amateur Worlds`,
          worldsYear,
          qualifyingYear,
          qualified,
          seasonClosed,
          summary: qualified
            ? auto
              ? "Eligible Canadian and international amateurs in this age band are invited."
              : ratingInvite
                ? `Rating ${player.rating} meets the ${ratingLine} Amateur Worlds line.`
                : `${points} amateur points meets the ${pointsNeededTotal}-point line.`
            : points >= pointsNeededTotal
              ? `${points} amateur points already meets the ${pointsNeededTotal}-point line.`
              : `${points} of ${pointsNeededTotal} points, rating ${player.rating || "n/a"} of ${ratingLine}.`,
          eventsPlayed: played,
          points,
          pointsNeeded: Math.max(0, pointsNeededTotal - points),
          rating: player.rating,
          ratingNeeded: Math.max(0, ratingLine - (player.rating || 0)),
          notes: [
            ...notesBase,
            primaryAge
              ? "Primary Amateur Worlds invites count all amateur points."
              : "A secondary MA1/FA1 invite counts only points earned while playing that division.",
            age.unknown
              ? "Age is unknown from divisions played. Primary Worlds is Junior at 18 or younger, Amateur at 19-39, or Masters at 40 or older."
              : "",
          ].filter(Boolean),
        },
        events,
        divisionFor(division),
      ),
    );
  }

  if (age.mastersFloor) {
    const division = mastersDivision(age.female, age.pro, age.mastersFloor);
    const needed = MASTERS_POINTS_2027[division] ?? 0;
    const autoDivision = MASTERS_AUTO_2027.has(division);
    const autoCountry = !age.pro && (country === "canada" || country === "international");
    const points = classPoints(player, qualifyingYear, age.pro);
    tracks.push(
      baseTrack(
        {
          id: `masters-${worldsYear}`,
          title: `${worldsYear} Masters Worlds`,
          worldsYear,
          qualifyingYear,
          qualified: played >= MIN_EVENTS && (autoDivision || autoCountry || (needed > 0 && points >= needed)),
          seasonClosed,
          summary:
            played >= MIN_EVENTS && (autoDivision || autoCountry)
              ? `${division} is invited if the other eligibility rules are met.`
              : points >= needed && needed > 0
                ? `${points} ${age.pro ? "pro" : "amateur"} points already meets the ${needed}-point line for ${division}.`
                : `${points} of ${needed} ${age.pro ? "pro" : "amateur"} points for ${division}.`,
          eventsPlayed: played,
          points,
          pointsNeeded: autoDivision || autoCountry ? 0 : Math.max(0, needed - points),
          notes: [
            ...notesBase,
            `Oldest masters division played suggests age ${age.mastersFloor}+. An older primary division can have a lower points bar.`,
          ],
        },
        events,
        divisionFor(division),
      ),
    );
  }

  if (!age.pro && age.juniorCap) {
    const division = juniorDivision(age.female, age.juniorCap);
    const needed = JUNIOR_POINTS_2027[division] ?? 0;
    const auto = JUNIOR_AUTO_2027.has(division) || country === "canada" || country === "international";
    const points = classPoints(player, qualifyingYear, false);
    tracks.push(
      baseTrack(
        {
          id: `junior-${worldsYear}`,
          title: `${worldsYear} Junior Worlds`,
          worldsYear,
          qualifyingYear,
          qualified: played >= MIN_EVENTS && (auto || points >= needed),
          seasonClosed,
          summary:
            played >= MIN_EVENTS && auto
              ? `${division} is invited if the other eligibility rules are met.`
              : points >= needed && needed > 0
                ? `${points} amateur points already meets the ${needed}-point line for ${division}.`
                : `${points} of ${needed} amateur points for ${division}.`,
          eventsPlayed: played,
          points,
          pointsNeeded: auto ? 0 : Math.max(0, needed - points),
          notes: [
            ...notesBase,
            `Junior division played suggests PDGA age ${age.juniorCap} or younger.`,
          ],
        },
        events,
        divisionFor(division),
      ),
    );
  }

  return tracks.map((track) => {
    if (track.eventsPlayed < MIN_EVENTS) {
      return {
        ...track,
        qualified: false,
        summary: `Need ${MIN_EVENTS - track.eventsPlayed} more event${MIN_EVENTS - track.eventsPlayed === 1 ? "" : "s"} this season. ${track.summary}`,
      };
    }
    if (seasonClosed) {
      return {
        ...track,
        recipes: [],
        ratingAdvice: track.qualified ? [] : track.ratingAdvice,
        notes: track.qualified
          ? track.notes
          : [...track.notes, `${qualifyingYear} is closed. Use the next season track for remaining-play advice.`],
      };
    }
    return track;
  });
}

export function worldsTracks(player: PlayerProfile, now = new Date()): WorldsTrack[] {
  if (!player.seasonPoints && !(player.pastTournaments ?? []).some((event) => event.points != null)) {
    return [];
  }
  const year = now.getFullYear();
  const month = now.getMonth();
  const current = qualifyYear(player, year, year + 1, now);
  if (month <= 2) {
    return [...qualifyYear(player, year - 1, year, now), ...current];
  }
  return current;
}

export function hasWorldsData(player: PlayerProfile) {
  return Boolean(player.seasonPoints || (player.pastTournaments ?? []).some((event) => event.points != null));
}
