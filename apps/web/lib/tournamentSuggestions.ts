import type { FoundTournament } from "@/lib/desiredTournaments";
import type { PastTournament, PlayerProfile } from "@/lib/types";
import { stateAbbrFrom, stateByAbbr } from "@/lib/usStates";
import { locationRegion } from "@/lib/regions";

export type SuggestionProfile = Pick<
  PlayerProfile,
  "hometown" | "region" | "division" | "classification" | "rating" | "country" | "pastTournaments" | "upcomingTournaments"
>;

export type TournamentSuggestion = { score: number; reasons: string[] };
export type SuggestedTournament = FoundTournament & { suggestion: TournamentSuggestion };

const LEVELS: Record<string, number> = { L: 0, C: 1, B: 2, A: 3, ES: 4, NT: 4, M: 5 };
const BIG_TIERS = ["M", "NT", "ES"];

const NEIGHBORS: Record<string, string> = {
  AL: "FL GA MS TN", AK: "", AZ: "CA NV UT CO NM", AR: "LA MS MO OK TN TX",
  CA: "AZ NV OR", CO: "AZ KS NE NM OK UT WY", CT: "MA NY RI", DE: "MD PA",
  DC: "MD VA", FL: "AL GA", GA: "AL FL NC SC TN", HI: "", ID: "MT NV OR UT WA WY",
  IL: "IN IA KY MO WI", IN: "IL KY MI OH", IA: "IL MN MO NE SD WI", KS: "CO MO NE OK",
  KY: "IL IN MO OH TN VA WV", LA: "AR MS TX", ME: "NH", MD: "DE DC PA VA WV",
  MA: "CT NH NY RI VT", MI: "IN OH WI", MN: "IA ND SD WI", MS: "AL AR LA TN",
  MO: "AR IL IA KS KY NE OK TN", MT: "ID ND SD WY", NE: "CO IA KS MO SD WY",
  NV: "AZ CA ID OR UT", NH: "ME MA VT", NJ: "DE NY PA", NM: "AZ CO OK TX UT",
  NY: "CT MA NJ PA VT", NC: "GA SC TN VA", ND: "MN MT SD", OH: "IN KY MI PA WV",
  OK: "AR CO KS MO NM TX", OR: "CA ID NV WA", PA: "DE MD NJ NY OH WV",
  RI: "CT MA", SC: "GA NC", SD: "IA MN MT NE ND WY", TN: "AL AR GA KY MS MO NC VA",
  TX: "AR LA NM OK", UT: "AZ CO ID NV WY", VT: "MA NH NY", VA: "DC KY MD NC TN WV",
  WA: "ID OR", WV: "KY MD OH PA VA", WI: "IL IA MI MN", WY: "CO ID MT NE SD UT",
};

function city(value: string) {
  return value
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\bst\b/g, "saint")
    .replace(/\bft\b/g, "fort")
    .replace(/\bmt\b/g, "mount")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function countryName(value: string) {
  const normalized = value.trim().toLowerCase();
  return ["us", "usa", "united states of america"].includes(normalized) ? "united states" : normalized;
}

function place(location: string) {
  const parts = (location || "").split(",").map((part) => part.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const state = stateAbbrFrom(parts[i]);
    if (state) {
      const display = i > 0 ? parts[i - 1] : "";
      return {
        cities: display.split("/").map(city).filter(Boolean),
        display,
        state,
        region: state,
        country: "united states",
      };
    }
  }
  const country = parts.length > 1 ? countryName(parts[parts.length - 1]) : "";
  const display = parts.length > 1 ? parts[0] : "";
  return {
    cities: display ? [city(display)] : [],
    display,
    state: "",
    region: parts.length > 2 ? `${parts[parts.length - 2].toLowerCase()}, ${country}` : country,
    country,
  };
}

function tiers(value?: string) {
  return (value || "")
    .toUpperCase()
    .split(/[\/,\s]+/)
    .filter(Boolean)
    .map((tier) => (/^X[ABC]$/.test(tier) ? tier.slice(1) : tier === "MAJOR" ? "M" : tier))
    .filter((tier) => tier in LEVELS);
}

function tierLabel(tier: string) {
  if (tier === "L") return "league";
  if (tier === "M") return "major";
  if (tier === "NT") return "National Tour";
  if (tier === "ES") return "Elite Series";
  return `${tier}-tier`;
}

const GENERIC = new Set([
  "the", "a", "an", "and", "of", "at", "in", "annual", "disc", "golf", "tournament",
  "pdga", "flex", "start", "open", "classic", "series", "pro", "am", "amateur", "weekend",
]);

function nameTokens(name: string) {
  return (name || "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(?:presented|sponsored|powered|driven|brought to you)\s+by\b.*$/, " ")
    .replace(/^.*?\bpresents\b/, " ")
    .replace(/\b(?:19|20)\d{2}\b/g, " ")
    .replace(/\b\d+(?:st|nd|rd|th)\b/g, " ")
    .replace(/\b(?:stop|session|week|round)\s*#?\s*\d+\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((word) => word && !GENERIC.has(word) && !/^(?:ii|iii|iv|vi|vii|viii|ix|xi|xii|xiii|xiv|xv|\d+)$/.test(word));
}

function nameMatch(a: string[], b: string[]): "same" | "similar" | null {
  if (!a.length || !b.length) return null;
  if (a.join(" ") === b.join(" ")) return "same";
  const left = new Set(a);
  const right = new Set(b);
  const shared = Array.from(left).filter((word) => right.has(word)).length;
  const union = new Set([...a, ...b]).size;
  if (shared >= 2 && shared / union >= 0.75) return "same";
  if (shared >= 3 && shared / Math.min(left.size, right.size) >= 0.75) return "similar";
  return null;
}

function ratingTiers(rating: number) {
  if (rating >= 1000) return ["A", "ES", "NT", "M"];
  if (rating >= 970) return ["A", "B", "ES"];
  if (rating >= 930) return ["A", "B"];
  if (rating >= 890) return ["B", "C"];
  if (rating > 0) return ["C"];
  return ["C", "B"];
}

function history(profile: SuggestionProfile): PastTournament[] {
  return (profile.pastTournaments ?? [])
    .filter(Boolean)
    .slice()
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .slice(0, 50);
}

function preferences(profile: SuggestionProfile) {
  const past = history(profile);
  const counts = new Map<string, number>();
  let total = 0;
  past.forEach((event, index) => {
    const weight = index < 15 ? 1 : 0.6;
    const eventTiers = tiers(event.tier);
    if (eventTiers.length) total += weight;
    for (const tier of eventTiers) counts.set(tier, (counts.get(tier) ?? 0) + weight);
  });
  const preferred = Array.from(counts.entries())
    .filter(([, count]) => count / (total || 1) >= 0.15 || count >= 3)
    .sort((a, b) => b[1] - a[1])
    .map(([tier]) => tier);
  const fallback = total < 4 || !preferred.length ? ratingTiers(Number(profile.rating) || 0) : [];
  return { past, counts, total, preferred, fallback };
}

export function suggestionStates(profile: SuggestionProfile) {
  const home = place(profile.hometown).state;
  const counts = new Map<string, number>();
  for (const event of history(profile)) {
    const state = place(event.location).state;
    if (state && state !== home) counts.set(state, (counts.get(state) ?? 0) + 1);
  }
  const previous = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).map(([state]) => state);
  return [...(home ? [home] : []), ...previous].slice(0, 3);
}

export function suggestionTiers(profile: SuggestionProfile) {
  const { preferred, fallback, counts } = preferences(profile);
  const result = new Set<string>();
  const occasional = Array.from(counts.keys()).filter((tier) => tier !== "L");
  for (const tier of [...preferred, ...fallback, ...occasional]) {
    result.add(tier);
    if (["A", "B", "C"].includes(tier)) result.add(`X${tier}`);
  }
  return Array.from(result);
}

export function tournamentSuggester(profile: SuggestionProfile) {
  const { past, counts, total, preferred, fallback } = preferences(profile);
  const home = place(profile.hometown);
  const homeCountry = countryName(profile.country || "") || home.country;
  const previous = past.map((event) => ({ event, location: place(event.location), tokens: nameTokens(event.name) }));
  const division = (profile.division || "").toUpperCase();
  const classification = (profile.classification || "").toLowerCase();
  const pro = /professional|^pro$/.test(classification)
    ? true
    : /amateur/.test(classification)
      ? false
      : division
        ? /^[MF]P/.test(division)
        : null;
  const junior = /^[MF]J/.test(division);
  const masters = /^[MF][PA]\d{2}$/.test(division) || past.some((event) => /masters/i.test(event.name) || /^[MF][PA][4-9]\d$/.test(event.division || ""));
  const playedDoubles = past.some((event) => /\bdoubles\b/i.test(event.name));
  const successful = previous.filter(({ event }) => {
    const finish = parseInt(event.place || "", 10);
    return finish >= 1 && finish <= 3;
  });

  return (event: FoundTournament): TournamentSuggestion | null => {
    const name = event.name || "";
    const eventClass = (event.classification || "").toLowerCase();
    if (pro === true && (["am", "amateur"].includes(eventClass) || /\b(?:am|amateur)\s+weekend\b/i.test(name))) return null;
    if (pro === false && (["pro", "professional"].includes(eventClass) || /\bpro[\s-]+weekend\b/i.test(name))) return null;
    if (division.startsWith("M") && /\b(?:women(?:['’]s)?|ladies|lady|fpo|female)\b/i.test(name)) return null;
    if (division.startsWith("F") && /\bmen(?:['’]s)?\b/i.test(name)) return null;
    if (!junior && /\b(?:junior|juniors|youth)\b/i.test(name)) return null;
    if (!masters && /\bmasters\b/i.test(name)) return null;
    if (!playedDoubles && /\bdoubles\b/i.test(name)) return null;

    const endDate = event.endDate || event.date;
    if ((profile.upcomingTournaments ?? []).some((scheduled) => scheduled.date && event.date <= scheduled.date && scheduled.date <= endDate)) {
      return null;
    }

    const location = place(event.location);
    const eventTiers = tiers(event.tier);
    const tokens = nameTokens(name);
    const reasons: string[] = [];
    let score = 0;
    let locationScore = 0;

    const sameEvents = previous.filter((item) => nameMatch(tokens, item.tokens) === "same");
    const similarEvents = previous.filter((item) => nameMatch(tokens, item.tokens) === "similar");
    const repeated = sameEvents.find((item) =>
      !item.location.country || !location.country || item.location.country === location.country,
    );
    const series = similarEvents.find((item) => item.location.region && item.location.region === location.region && item.tokens[0] === tokens[0]);

    const cityHistory = previous.filter((item) =>
      item.location.region &&
      item.location.region === location.region &&
      item.location.cities.some((value) => location.cities.includes(value)),
    );
    const regionHistory = previous.filter((item) => item.location.region && item.location.region === location.region);
    const homeCity = Boolean(home.region && home.region === location.region && home.cities.some((value) => location.cities.includes(value)));
    const homeRegion = Boolean(home.region && home.region === location.region);

    if (homeCity) {
      locationScore = 4;
      reasons.push("In your hometown");
    }
    if (cityHistory.length) {
      locationScore = Math.max(locationScore, 4) + (homeCity ? 0.5 : 0);
      if (!homeCity) {
        const display = location.display.replace(/\b\w+/g, (word) => word[0].toUpperCase() + word.slice(1).toLowerCase());
        reasons.push(`You've played in ${display} before`);
      }
    }
    const localRegion = locationRegion(profile.hometown, profile.region);
    if (!locationScore && localRegion && !localRegion.id.endsWith("-other") && localRegion.id === locationRegion(event.location)?.id) {
      locationScore = 3.5;
      reasons.push(`In your region of ${localRegion.name}`);
    }
    if (!locationScore && homeRegion) {
      locationScore = 3;
      reasons.push(location.state ? `In your home state of ${stateByAbbr(location.state)?.name}` : "In your home region");
    }
    if (!locationScore && regionHistory.length) {
      locationScore = 2.5 + Math.min(0.5, regionHistory.length * 0.1);
      reasons.push(`You've played in ${location.state ? stateByAbbr(location.state)?.name : location.display} before`);
    }
    if (!locationScore && home.state && (NEIGHBORS[home.state] || "").split(" ").includes(location.state) && location.state) {
      locationScore = 1.5;
      reasons.push(`In neighboring ${stateByAbbr(location.state)?.name}`);
    }

    let tierScore = 0;
    let tierReason = "";
    for (const tier of eventTiers) {
      let current = 0;
      let reason = "";
      if (preferred.includes(tier)) {
        current = 3 + Math.min(0.5, (counts.get(tier) ?? 0) / (total || 1));
        reason = tier === "L" ? "You've played league events before" : `You've played ${tierLabel(tier)} events before`;
      } else if (fallback.includes(tier)) {
        current = 3;
        reason = profile.rating ? `Fits your player rating of ${profile.rating}` : "Fits your division";
      } else if (counts.has(tier)) {
        current = 2.5;
        reason = `You've played ${tierLabel(tier)} events before`;
      } else {
        const stepUp = successful.some(({ event: played }) =>
          tiers(played.tier).some((previousTier) => previousTier !== "L" && LEVELS[tier] === LEVELS[previousTier] + 1),
        );
        if (stepUp && tier !== "L") {
          current = 1.5;
          reason = "A chance to try a higher tier after a top-three finish";
        } else if ([...preferred, ...fallback].some((value) => value !== "L" && tier !== "L" && Math.abs(LEVELS[value] - LEVELS[tier]) === 1)) {
          current = 1;
          reason = "Close to the tiers you usually play";
        }
      }
      if (current > tierScore) {
        tierScore = current;
        tierReason = reason;
      }
    }

    if (eventTiers.includes("L") && !counts.has("L")) return null;

    if (
      !locationScore &&
      eventTiers.some((tier) => BIG_TIERS.includes(tier) && counts.has(tier)) &&
      location.country &&
      location.country === homeCountry
    ) {
      locationScore = 2.5;
    }

    if (!home.region && !previous.some((item) => item.location.region) && (!homeCountry || homeCountry === location.country)) {
      locationScore = 2.5;
    }

    if (repeated) {
      score += 5;
      reasons.unshift("You've played this tournament before");
      if (successful.some((item) => item.event === repeated.event)) {
        score += 0.5;
        reasons.push("You previously finished in the top three");
      }
    } else if (series) {
      score += 2;
      reasons.unshift("Similar to a tournament you've played");
    }

    score += locationScore + tierScore;
    if (tierReason && (tierScore >= 1.5 || repeated)) reasons.push(tierReason);

    if (
      previous.some((item) => item.event.date && event.date && item.event.date.slice(5, 7) === event.date.slice(5, 7) && item.event.date.slice(0, 4) !== event.date.slice(0, 4))
    ) {
      score += 0.25;
    }

    if (!repeated) {
      if (tierScore < 2 && !(locationScore >= 4 && tierScore >= 1.5)) return null;
      if (locationScore < 2.5) return null;
      if (score < 5.5) return null;
      const locatedHistory = previous.filter((item) => item.location.cities.length > 0).length;
      if (
        locatedHistory >= 5 &&
        !homeCity &&
        !cityHistory.length &&
        !series &&
        !(!homeRegion && regionHistory.length >= 2) &&
        !eventTiers.some((tier) => BIG_TIERS.includes(tier) && counts.has(tier))
      ) {
        return null;
      }
    } else if (tierScore === 0) {
      return null;
    }

    return { score, reasons: reasons.slice(0, 3) };
  };
}
