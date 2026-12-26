import { parseEventResultsHtml } from "@/lib/pdgaEventHtml";

const PDGA_HEADERS = {
  Accept: "application/json, text/html",
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

export type LivePlayer = {
  pdgaNumber: string;
  name: string;
  hometown: string;
  rating: number;
  division: string;
};

type LiveEvent = {
  Divisions?: Array<{ Division?: string; Players?: number }>;
  LatestRound?: number | null;
  FinalRound?: number | null;
  TotalPlayers?: number | null;
};

type LiveScore = {
  FirstName?: string;
  LastName?: string;
  Name?: string;
  City?: string;
  StateProv?: string;
  Country?: string;
  PDGANum?: number | string;
  Rating?: number | string | null;
  Division?: string;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let nextRequestAt = 0;

async function pace() {
  const wait = nextRequestAt - Date.now();
  if (wait > 0) await sleep(wait);
  nextRequestAt = Date.now() + 350;
}

async function fetchPdga(url: string) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await pace();
    const response = await fetch(url, { headers: PDGA_HEADERS, cache: "no-store" });
    if (response.status === 429 || response.status === 403) {
      const retryAfter = Number(response.headers.get("retry-after"));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 15000 * (attempt + 1));
      continue;
    }
    if (!response.ok) throw new Error(`PDGA request failed (${response.status}).`);
    return response;
  }
  throw new Error("PDGA asked us to slow down. Try the quick load again in a few minutes.");
}

export async function listYearEvents(year: number, onPage?: (count: number) => void) {
  const ids: string[] = [];
  for (let page = 0; page < 600; page += 1) {
    const url =
      `https://www.pdga.com/tour/search?date_filter%5Bmin%5D%5Bdate%5D=${year}-01-01` +
      `&date_filter%5Bmax%5D%5Bdate%5D=${year}-12-31&page=${page}`;
    const html = await (await fetchPdga(url)).text();
    const pageIds = [...html.matchAll(/\/tour\/event\/(\d+)/g)].map((match) => match[1]);
    const unique = [...new Set(pageIds)];
    if (!unique.length) break;
    ids.push(...unique);
    onPage?.(ids.length);
    const displaying = html.match(/Displaying\s+\d+\s+-\s+(\d+)\s+of\s+(\d+)/);
    if (displaying && Number(displaying[1]) >= Number(displaying[2])) break;
  }
  return [...new Set(ids)];
}

function hometownFrom(score: LiveScore) {
  const city = (score.City ?? "").trim();
  const state = (score.StateProv ?? "").trim().toUpperCase();
  if (city && state) return `${city}, ${state}`;
  return state || city;
}

function playerFromScore(score: LiveScore): LivePlayer | null {
  if ((score.Country ?? "").toUpperCase() !== "US") return null;
  const pdgaNumber = String(score.PDGANum ?? "").replace(/\D/g, "");
  const name = (score.Name || `${score.FirstName ?? ""} ${score.LastName ?? ""}`).trim();
  if (!pdgaNumber || !name) return null;
  return {
    pdgaNumber,
    name,
    hometown: hometownFrom(score),
    rating: Number(score.Rating) || 0,
    division: (score.Division ?? "").trim(),
  };
}

async function scoresForDivision(tournId: string, division: string, round: number) {
  const url =
    `https://www.pdga.com/apps/tournament/live-api/live_results_fetch_round` +
    `?TournID=${encodeURIComponent(tournId)}&Division=${encodeURIComponent(division)}&Round=${round}`;
  const payload = (await (await fetchPdga(url)).json()) as { data?: { scores?: LiveScore[] } };
  return payload.data?.scores ?? [];
}

function addPlayers(scores: LiveScore[], players: LivePlayer[], seen: Set<string>) {
  for (const score of scores) {
    const player = playerFromScore(score);
    if (!player || seen.has(player.pdgaNumber)) continue;
    seen.add(player.pdgaNumber);
    players.push(player);
  }
}

async function playersFromLiveApi(tournId: string) {
  const payload = (await (
    await fetchPdga(
      `https://www.pdga.com/apps/tournament/live-api/live_results_fetch_event?TournID=${encodeURIComponent(tournId)}`,
    )
  ).json()) as { data?: LiveEvent };
  const event = payload.data;
  const divisions = event?.Divisions ?? [];
  const lastRound = Number(event?.LatestRound || event?.FinalRound || 1) || 1;
  const players: LivePlayer[] = [];
  const seen = new Set<string>();
  for (const division of divisions) {
    const code = division.Division;
    if (!code) continue;
    const rounds = lastRound === 1 ? [1] : [1, lastRound];
    for (const round of rounds) {
      addPlayers(await scoresForDivision(tournId, code, round), players, seen);
    }
  }
  return players;
}

export async function playersFromEvent(tournId: string) {
  try {
    const html = await (await fetchPdga(`https://www.pdga.com/tour/event/${encodeURIComponent(tournId)}`)).text();
    const parsed = parseEventResultsHtml(html);
    if (parsed.numbered) return parsed.players;
  } catch {
    // Fall through to the live results API when the event page has no parseable players.
  }
  return playersFromLiveApi(tournId);
}
