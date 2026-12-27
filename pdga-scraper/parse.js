import { parseCountry, parseResults, parseSeasonTotals } from "./parsePoints.js";
import { buildCareerStats } from "./careerStats.js";

const DIVISIONS = ["MPO", "FPO", "MA1", "MA2", "MA3", "FA1", "FA2", "MJ18", "FJ18"];
const MONTHS = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

function decode(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function monthNumber(value) {
  return MONTHS[value.slice(0, 3).toLowerCase()] ?? "";
}

function isoDate(year, month, day) {
  if (!year || !month || !day) return "";
  return `${year}-${month}-${day.padStart(2, "0")}`;
}

function parseResultDate(value) {
  const ranged = value.match(/(\d{1,2})-([A-Za-z]{3})(?:\s+to\s+\d{1,2}-[A-Za-z]{3})?-(\d{4})/);
  if (ranged) return isoDate(ranged[3], monthNumber(ranged[2]), ranged[1]);
  const single = value.match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})/);
  if (single) return isoDate(single[3], monthNumber(single[2]), single[1]);
  return "";
}

function parseUpcomingDate(value) {
  const match = value.match(/([A-Za-z]{3})\s+(\d{1,2}),\s+(\d{4})/);
  if (!match) return "";
  return isoDate(match[3], monthNumber(match[1]), match[2]);
}

function dateFromTitle(title) {
  const match = title.match(/on\s+(\d{1,2})-([A-Za-z]{3})(?:\s+to\s+\d{1,2}-[A-Za-z]{3})?-(\d{4})/i);
  if (!match) return "";
  return isoDate(match[3], monthNumber(match[2]), match[1]);
}

function locationFromTitle(title) {
  const match = title.match(/\sin\s(.+)\son\s/i);
  return match?.[1]?.trim() ?? "";
}

function parseName(html) {
  const heading = html.match(/<h1[^>]*id="page-title"[^>]*>([\s\S]*?)<\/h1>/i);
  return decode(heading?.[1] ?? "")
    .replace(/\s+#\d+\s*$/, "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "")
    .replace(/[A-Z0-9._%+-]+\s*(?:\(|\[)?at(?:\)|\])\s*[A-Z0-9.-]+\.[A-Z]{2,}/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeEmail(value) {
  return value
    .replace(/\(at\)|\[at\]/gi, "@")
    .replace(/\(dot\)|\[dot\]/gi, ".")
    .trim()
    .toLowerCase();
}

function parseEmail(html) {
  const mailto = html.match(/mailto:([^"'?\s>]+)/i)?.[1];
  const candidates = [
    mailto ? decodeURIComponent(mailto) : "",
    html.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? "",
    html.match(/[A-Z0-9._%+-]+\s*(?:\(|\[)?at(?:\)|\])\s*[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] ?? "",
  ];
  for (const candidate of candidates) {
    const email = normalizeEmail(candidate);
    if (email.includes("@") && !email.endsWith("@pdga.com")) return email;
  }
  return "";
}

const STATE_ABBR = {
  Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA",
  Colorado: "CO", Connecticut: "CT", Delaware: "DE", Florida: "FL", Georgia: "GA",
  Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
  Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD",
  Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO",
  Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
  "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND",
  Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI",
  "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
  Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI",
  Wyoming: "WY",
};

function parseHometown(html) {
  const location = html.match(/<li class="location">[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
  const raw = decode(location?.[1] ?? "");
  const parts = raw.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2 && STATE_ABBR[parts[1]]) return `${parts[0]}, ${STATE_ABBR[parts[1]]}`;
  return raw;
}

function parseTextField(html, className) {
  const match = html.match(new RegExp(`<li class="${className}[^"]*"[\\s\\S]*?<strong>[^<]*<\\/strong>\\s*([\\s\\S]*?)<\\/li>`, "i"));
  return decode(match?.[1] ?? "");
}

function parseNumberField(html, className) {
  const match = parseTextField(html, className).match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

function parsePhoto(html) {
  const pane = html.match(/pane-player-photo[\s\S]*?<\/div>\s*<\/div>/i)?.[0] ?? "";
  const src = pane.match(/<img[^>]+src="([^"]+)"/i)?.[1] ?? "";
  return src.startsWith("http") ? src : "";
}

function mapDivision(code, classification) {
  const value = (code || "").toUpperCase();
  if (DIVISIONS.includes(value)) return value;
  const pro = /professional/i.test(classification);
  if (value.startsWith("FJ")) return "FJ18";
  if (value.startsWith("MJ")) return "MJ18";
  if (value.startsWith("FA2")) return "FA2";
  if (value.startsWith("FA") || value.startsWith("FP") || value === "FPO") return pro || value.startsWith("FP") ? "FPO" : "FA1";
  if (value.startsWith("MA3")) return "MA3";
  if (value.startsWith("MA2")) return "MA2";
  if (value.startsWith("MA")) return pro ? "MPO" : "MA1";
  if (value.startsWith("MP") || value === "MPO" || pro) return "MPO";
  return "";
}

function parseBestDivision(html, classification) {
  const rows = [...html.matchAll(/<td class="division">\s*([A-Z0-9]{2,4})\s*·[\s\S]*?<td class="tournament-count">(\d+)/gi)];
  rows.sort((a, b) => Number(b[2]) - Number(a[2]));
  for (const row of rows) {
    const mapped = mapDivision(row[1], classification);
    if (mapped) return mapped;
  }
  return mapDivision("", classification);
}

function isWorlds(event) {
  return /world championships/i.test(event.name);
}

function isMajor(event) {
  const tier = String(event.tier || "").toUpperCase();
  return tier === "M" || tier === "XM" || isWorlds(event);
}

function isATier(event) {
  const tier = String(event.tier || "").toUpperCase();
  return tier === "A" || tier === "XA";
}

function uniqueEvents(events) {
  const seen = new Set();
  return events.filter((event) => {
    const key = event.eventId || `${event.name}|${event.date}`;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function buildAccomplishments({ rating, highestRating, careerEvents, careerWins, careerEarnings, past, careerResults }) {
  const items = [];
  const history = uniqueEvents(careerResults ?? past);
  const aTiers = history.filter(isATier).length;
  const worlds = history.filter(isWorlds).length;
  const majors = history.filter(isMajor).length;
  if (rating) items.push(`Current PDGA rating ${rating}`);
  if (highestRating) items.push(`Career-high PDGA rating ${highestRating}`);
  if (careerWins) items.push(`${careerWins} career PDGA wins`);
  if (careerEvents) items.push(`${careerEvents} career PDGA events`);
  items.push(`${aTiers} career A-tier events`);
  items.push(`${worlds} World Championship appearance${worlds === 1 ? "" : "s"}`);
  items.push(`${majors} major tournament appearance${majors === 1 ? "" : "s"}`);
  if (careerEarnings && careerEarnings !== "$0.00" && careerEarnings !== "$0") {
    items.push(`Career earnings ${careerEarnings}`);
  }
  for (const event of past.filter((item) => String(item.place).replace(/\D/g, "") === "1").slice(0, 8)) {
    items.push(`Won ${event.name}${event.date ? ` (${event.date.slice(0, 4)})` : ""}`);
  }
  return items;
}

function buildBio({ name, hometown, classification, rating, careerEvents, careerWins, tournamentsPlayedThisYear }) {
  const role = /professional/i.test(classification)
    ? "professional disc golfer"
    : /amateur/i.test(classification)
      ? "amateur disc golfer"
      : "disc golfer";
  const place = hometown ? ` from ${hometown}` : "";
  const ratingText = rating ? ` Current PDGA rating ${rating}.` : "";
  const careerText = careerEvents ? ` ${careerEvents} career event${careerEvents === 1 ? "" : "s"}` : "";
  const winsText = careerWins ? `${careerEvents ? " and " : " "}${careerWins} career win${careerWins === 1 ? "" : "s"}` : "";
  const seasonText = tournamentsPlayedThisYear
    ? ` ${tournamentsPlayedThisYear} event${tournamentsPlayedThisYear === 1 ? "" : "s"} this season.`
    : "";
  return `${name} is a ${role}${place}.${ratingText}${careerText}${winsText}${careerText || winsText ? "." : ""}${seasonText}`.replace(/\s+/g, " ").trim();
}

function parseRating(html) {
  const match = html.match(/Current Rating:<\/strong>\s*(\d+)/i);
  return match ? Number(match[1]) : 0;
}

function parseRatingHistory(html) {
  return [
    ...html.matchAll(
      /<td class="date"[^>]*>([\s\S]*?)<\/td>\s*<td class="player-rating">(\d+)<\/td>\s*<td class="round">(\d+)<\/td>/gi,
    ),
  ]
    .map((match) => ({
      date: parseResultDate(decode(match[1])),
      rating: Number(match[2]),
      roundsUsed: Number(match[3]),
    }))
    .filter((item) => item.date && item.rating);
}

function highestFromHistory(rating, history) {
  return Math.max(rating || 0, ...history.map((item) => item.rating), 0);
}


function parseLinkedEvent(html, className) {
  const block = html.match(new RegExp(`<li class="${className}">[\\s\\S]*?<\\/li>`, "i"))?.[0] ?? "";
  const match = block.match(/<a href="\/tour\/event\/(\d+)" title="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i);
  if (!match) return null;
  const title = decode(match[2]);
  return {
    eventId: match[1],
    name: decode(match[3]),
    date: dateFromTitle(title),
    location: locationFromTitle(title),
  };
}

function parseUpcoming(html) {
  const block = html.match(/<li class="upcoming-events">[\s\S]*?<\/details>/i)?.[0] ?? "";
  const listed = [...block.matchAll(/<li>([^<]+):\s*<a href="\/tour\/event\/(\d+)" title="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi)].map(
    (match) => ({
      eventId: match[2],
      name: decode(match[4]),
      date: parseUpcomingDate(decode(match[1])) || dateFromTitle(decode(match[3])),
      location: locationFromTitle(decode(match[3])),
    }),
  );
  const extras = [parseLinkedEvent(html, "current-events"), parseLinkedEvent(html, "next-event")].filter(Boolean);
  const seen = new Set();
  return [...extras, ...listed].filter((event) => {
    if (seen.has(event.eventId)) return false;
    seen.add(event.eventId);
    return true;
  });
}

function parsePlayerResults(html) {
  return parseResults(html, parseResultDate);
}

async function eventLocation(eventId) {
  try {
    const response = await fetch(
      `https://www.pdga.com/apps/tournament/live-api/live_results_fetch_event?TournID=${eventId}`,
    );
    if (!response.ok) return "";
    const payload = await response.json();
    return payload.data?.LocationShort || payload.data?.Location || "";
  } catch {
    return "";
  }
}

async function fillLocations(events) {
  const missing = [...new Set(events.filter((event) => !event.location).map((event) => event.eventId))];
  const locations = new Map();
  await Promise.all(
    missing.map(async (eventId) => {
      locations.set(eventId, await eventLocation(eventId));
    }),
  );
  return events.map((event) => ({
    ...event,
    location: event.location || locations.get(event.eventId) || "",
  }));
}

function uniquePast(events) {
  const seen = new Set();
  return events.filter((event) => {
    const key = `${event.name}|${event.date}|${event.place}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function parsePdgaPlayer(pdgaNumber, currentHtml, previousHtml, historyHtml = "", extraHtml = [], detailsHtml = undefined) {
  if (!currentHtml.includes(`#${pdgaNumber}`) && !parseName(currentHtml)) {
    throw new Error("No PDGA player found for that number.");
  }

  const upcoming = await fillLocations(parseUpcoming(currentHtml));
  const currentResults = parsePlayerResults(currentHtml);
  const previousResults = parsePlayerResults(previousHtml);
  const careerResults = uniquePast([
    ...currentResults,
    ...previousResults,
    ...extraHtml.flatMap((html) => parsePlayerResults(html)),
  ]);
  const past = uniquePast(await fillLocations([...currentResults, ...previousResults])).sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const name = parseName(currentHtml);
  const hometown = parseHometown(currentHtml);
  const rating = parseRating(currentHtml);
  const ratingHistory = parseRatingHistory(historyHtml);
  const highestRating = highestFromHistory(rating, ratingHistory);
  const classification = parseTextField(currentHtml, "classification");
  const membershipStatus = parseTextField(currentHtml, "membership-status");
  const country = parseCountry(currentHtml);
  const seasonPoints = parseSeasonTotals(currentHtml);
  const previousSeasonPoints = parseSeasonTotals(previousHtml);
  const careerEvents = parseNumberField(currentHtml, "career-events");
  const careerWins = parseNumberField(currentHtml, "career-wins");
  const careerEarnings = parseTextField(currentHtml, "career-earnings");
  const tournamentsPlayedThisYear = new Set(currentResults.map((event) => event.eventId)).size;
  const tournamentsPlayedPreviousYear = new Set(previousResults.map((event) => event.eventId)).size;
  const pastTournaments = past.map(({ name, date, location, place, tier, points, division }) => ({
    name,
    date,
    location,
    place,
    tier,
    points,
    division,
  }));

  return {
    pdgaNumber,
    name,
    hometown,
    contactEmail: parseEmail(currentHtml),
    photoUrl: parsePhoto(currentHtml),
    bio: buildBio({
      name,
      hometown,
      classification,
      rating,
      careerEvents,
      careerWins,
      tournamentsPlayedThisYear,
    }),
    rating,
    highestRating,
    ratingHistory,
    ...(detailsHtml !== undefined
      ? { careerStats: buildCareerStats(pdgaNumber, careerResults, detailsHtml, parseResultDate) }
      : {}),
    division: parseBestDivision(currentHtml, classification),
    classification,
    membershipStatus,
    country,
    seasonPoints,
    previousSeasonPoints,
    tournamentsPlayedThisYear,
    tournamentsPlayedPreviousYear,
    upcomingTournaments: upcoming.map(({ name, date, location }) => ({ name, date, location })),
    pastTournaments,
    accomplishments: buildAccomplishments({
      rating,
      highestRating,
      careerEvents,
      careerWins,
      careerEarnings,
      past: pastTournaments,
      careerResults,
    }),
  };
}

export { parseResultDate, parseTextField };
