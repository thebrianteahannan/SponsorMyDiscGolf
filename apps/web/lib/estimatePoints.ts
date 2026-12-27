import { POINTS_FACTORS, pointsFactor } from "@/lib/worldsCriteria";
import type { BacklogPlayer } from "@/lib/playerBacklog";
import type { PastTournament, SeasonDivisionPoints } from "@/lib/types";

type TournamentData = {
  tier: string;
  tierPro: string;
  tierAm: string;
  divisions: Array<{
    division: string;
    players: number;
    results: Array<{ pdgaNumber: string; place: string; dnf: boolean }>;
  }>;
};

const cache = new Map<string, { at: number; value: Promise<TournamentData | null> }>();

function decode(value: string) {
  return value
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function get(url: string) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`PDGA request failed (${response.status}).`);
  return response;
}

async function findTournament(event: PastTournament, year: number): Promise<TournamentData | null> {
  const params = new URLSearchParams({
    "date_filter[min][date]": `${year}-01-01`,
    "date_filter[max][date]": `${year}-12-31`,
    OfficialName: event.name,
    page: "0",
  });
  const search = await (await get(`https://www.pdga.com/tour/search?${params}`)).text();
  const matches: string[] = [];
  for (const row of search.matchAll(/<tr class="(?:odd|even) tid-(\d+)[^"]*"[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const link = row[2].match(/<a href="\/tour\/event\/\d+"[^>]*>([\s\S]*?)<\/a>/i);
    if (link && decode(link[1]).toLowerCase() === decode(event.name).toLowerCase()) matches.push(row[1]);
  }

  for (const id of matches.slice(0, 5)) {
    const payload = (await (
      await get(`https://www.pdga.com/apps/tournament/live-api/live_results_fetch_event?TournID=${id}`)
    ).json()) as {
      data?: {
        StartDate?: string;
        EndDate?: string;
        Tier?: string;
        TierPro?: string;
        TierAm?: string;
        Divisions?: Array<{ Division: string; Players: number }>;
      };
    };
    const data = payload.data;
    if (!data || (data.StartDate && data.StartDate !== event.date && data.EndDate !== event.date)) continue;
    const html = await (await get(`https://www.pdga.com/tour/event/${id}`)).text();
    const headings = [...html.matchAll(/<h3 class="division" id="([^"]+)">/gi)];
    const divisions = (data.Divisions ?? []).map((division) => ({
      division: division.Division,
      players: Number(division.Players) || 0,
      results: [] as Array<{ pdgaNumber: string; place: string; dnf: boolean }>,
    }));

    for (let i = 0; i < headings.length; i += 1) {
      const section = html.slice(headings[i].index, headings[i + 1]?.index ?? html.length);
      const division = divisions.find((item) => item.division === headings[i][1]);
      if (!division) continue;
      for (const row of section.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const pdgaNumber = row[1].match(/<td\b[^>]*class="pdga-number"[^>]*>([\s\S]*?)<\/td>/i)?.[1];
        const place = row[1].match(/<td\b[^>]*class="place"[^>]*>([\s\S]*?)<\/td>/i)?.[1];
        if (pdgaNumber === undefined || place === undefined) continue;
        const total = row[1].match(/<td\b[^>]*class="total"[^>]*>([\s\S]*?)<\/td>/i)?.[1] ?? "";
        division.results.push({
          pdgaNumber: decode(pdgaNumber),
          place: decode(place),
          dnf: /DNF|DNS|DQ/i.test(total),
        });
      }
    }
    return {
      tier: data.Tier ?? "",
      tierPro: data.TierPro ?? data.Tier ?? "",
      tierAm: data.TierAm ?? data.Tier ?? "",
      divisions,
    };
  }
  return null;
}

function tournament(event: PastTournament, year: number) {
  const key = `${year}|${event.name}|${event.date}`;
  const existing = cache.get(key);
  if (existing && Date.now() - existing.at < 6 * 60 * 60 * 1000) return existing.value;
  if (cache.size >= 500) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  const value = findTournament(event, year).catch(() => {
    cache.delete(key);
    return null;
  });
  cache.set(key, { at: Date.now(), value });
  return value;
}

function placeNumber(value?: string) {
  const match = String(value ?? "").trim().match(/^(?:T\s*)?(\d+)\*?$/i);
  return match ? Number(match[1]) : 0;
}

export async function estimateCurrentYearPoints(player: BacklogPlayer) {
  const year = new Date().getFullYear();
  const events = (player.pastTournaments ?? []).filter((event) => event.date.startsWith(`${year}-`));
  if (!events.length) return null;

  const calculated: Array<PastTournament | null> = new Array(events.length).fill(null);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(4, events.length) }, async () => {
      while (next < events.length) {
        const index = next++;
        const event = events[index];
        const place = placeNumber(event.place);
        if (!place) {
          if (/DNF|DNS|DQ/i.test(event.place ?? "")) calculated[index] = { ...event, points: 0 };
          continue;
        }
        const data = await tournament(event, year);
        if (!data) continue;
        const division = data.divisions.find((item) =>
          item.results.some((result) => result.pdgaNumber === player.pdgaNumber),
        ) ?? data.divisions.find((item) => item.division === event.division);
        if (!division) continue;
        const result = division.results.find((item) => item.pdgaNumber === player.pdgaNumber);
        if (result?.dnf) {
          calculated[index] = { ...event, division: division.division, points: 0 };
          continue;
        }
        const pro = /^(MP|FP)/.test(division.division);
        const tier = (pro ? data.tierPro : data.tierAm) || event.tier || data.tier;
        if (!POINTS_FACTORS[division.division] || ["L", "XL", "U"].includes(tier.toUpperCase())) continue;
        const field = division.players || division.results.length;
        const finalPlace = placeNumber(result?.place) || place;
        const points = Math.max(0, field - finalPlace + 1) * pointsFactor(division.division, tier);
        calculated[index] = { ...event, division: division.division, points };
      }
    }),
  );

  const available = calculated.filter((event): event is PastTournament => event !== null);
  if (!available.length) return null;

  const byDivision = new Map<string, SeasonDivisionPoints>();
  for (const event of available) {
    const division = event.division || player.division || "";
    const row = byDivision.get(division) ?? {
      division,
      class: /^(MP|FP)/.test(division) ? "pro" : "amateur",
      events: 0,
      points: 0,
    };
    row.events += 1;
    row.points += event.points ?? 0;
    byDivision.set(division, row);
  }
  const rows = [...byDivision.values()];
  return {
    seasonPoints: {
      year,
      proTotal: rows.filter((row) => row.class === "pro").reduce((sum, row) => sum + row.points, 0),
      amateurTotal: rows.filter((row) => row.class !== "pro").reduce((sum, row) => sum + row.points, 0),
      byDivision: rows,
    },
    pastTournaments: available,
    partial: available.length < events.length,
  };
}
