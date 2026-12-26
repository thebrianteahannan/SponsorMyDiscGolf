import { easternToday, parsePdgaDates, type FoundTournament } from "@/lib/desiredTournaments";
import { stateByAbbr } from "@/lib/usStates";
import { matchesLocation, regionById } from "@/lib/regions";

const TIERS = new Set(["M", "NT", "ES", "A", "B", "C", "XA", "XB", "XC", "L"]);
const cache = new Map<string, { at: number; data: SearchResult }>();

type SearchResult = { tournaments: FoundTournament[]; page: number; hasMore: boolean; total: number };

function clean(value: string) {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (match, entity: string) => {
      if (entity[0] === "#") {
        const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
      }
      return ({ amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " } as Record<string, string>)[entity.toLowerCase()] ?? match;
    })
    .replace(/\s+,/g, ",")
    .replace(/\s+/g, " ")
    .trim();
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const region = url.searchParams.get("region") ?? "";
  const city = url.searchParams.get("city") ?? "";
  if (!region && !city) return searchTournaments(request);

  const state = url.searchParams.get("state") || regionById(region)?.state || "";
  const page = Math.min(100, Math.max(0, parseInt(url.searchParams.get("page") ?? "0", 10) || 0));
  async function load(index: number) {
    const next = new URL(url);
    next.searchParams.delete("region");
    next.searchParams.delete("city");
    if (state) next.searchParams.set("state", state);
    next.searchParams.set("page", String(index));
    const response = await searchTournaments(new Request(next));
    if (!response.ok) throw new Error("Could not load tournaments from PDGA. Try again or add a tournament manually.");
    return (await response.json()) as SearchResult;
  }

  try {
    const first = await load(0);
    const all = [...first.tournaments];
    const count = first.hasMore ? Math.min(101, Math.max(1, Math.ceil(first.total / 25))) : 1;
    for (let start = 1; start < count; start += 8) {
      const pages = await Promise.all(
        Array.from({ length: Math.min(8, count - start) }, (_, index) => load(start + index)),
      );
      for (const result of pages) all.push(...result.tournaments);
    }
    const unique = [...new Map(all.map((event) => [event.id, event])).values()];
    const filtered = unique.filter((event) => matchesLocation(event.location, { state: "", region, city }));
    return Response.json({
      tournaments: filtered.slice(page * 25, (page + 1) * 25),
      page,
      hasMore: (page + 1) * 25 < filtered.length,
      total: filtered.length,
    } satisfies SearchResult);
  } catch {
    return Response.json(
      { error: "Could not load tournaments from PDGA. Try again or add a tournament manually." },
      { status: 502 },
    );
  }
}

async function searchTournaments(request: Request) {
  const query = new URL(request.url).searchParams;
  const today = easternToday();
  const nextYear = new Date(`${today}T00:00:00Z`);
  nextYear.setUTCFullYear(nextYear.getUTCFullYear() + 1);
  let start = today;
  let end = nextYear.toISOString().slice(0, 10);
  const month = query.get("month") ?? "";
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    const [year, number] = month.split("-").map(Number);
    const first = `${month}-01`;
    const last = new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
    start = first > today ? first : today;
    end = last;
    if (end < start) return Response.json({ tournaments: [], page: 0, hasMore: false, total: 0 });
  }
  const page = Math.min(100, Math.max(0, parseInt(query.get("page") ?? "0", 10) || 0));
  const params = new URLSearchParams({
    "date_filter[min][date]": start,
    "date_filter[max][date]": end,
    order: "StartDate",
    sort: "asc",
    page: String(page),
  });
  const name = (query.get("q") ?? "").trim().slice(0, 100);
  if (name) params.set("OfficialName", name);
  for (const state of (query.get("state") ?? "").split(",")) {
    if (state && stateByAbbr(state)) params.append("State[]", state.toUpperCase());
  }
  for (const tier of (query.get("tier") ?? "").split(",")) {
    if (TIERS.has(tier)) params.append("Tier[]", tier);
  }
  const classification = query.get("classification") ?? "";
  if (["Pro", "Am", "Pro-Am"].includes(classification)) params.set("Classification[]", classification);

  const url = `https://www.pdga.com/tour/search?${params}`;
  const cached = cache.get(url);
  if (cached && Date.now() - cached.at < 15 * 60 * 1000) return Response.json(cached.data);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "text/html",
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`PDGA request failed (${response.status}).`);
    const html = await response.text();
    const tournaments: FoundTournament[] = [];
    for (const row of html.matchAll(/<tr\b([^>]*\btid-(\d+)[^>]*)>([\s\S]*?)<\/tr>/gi)) {
      const cells: Record<string, string> = {};
      for (const cell of row[3].matchAll(/<td\b[^>]*class="[^"]*views-field-(\w+)[^"]*"[^>]*>([\s\S]*?)<\/td>/gi)) {
        cells[cell[1]] = clean(cell[2]);
      }
      const dates = parsePdgaDates(cells.StartDate ?? "");
      if (!dates || dates.endDate < today || !cells.OfficialName) continue;
      if (/status-(?:Canceled|Cancelled)/i.test(row[1])) continue;
      tournaments.push({
        id: `pdga-${row[2]}`,
        name: cells.OfficialName,
        ...dates,
        location: cells.Location ?? "",
        tier: cells.Tier ?? "",
        classification: cells.Classification ?? "",
      });
    }
    const display = clean(html).match(/Displaying\s+([\d,]+)\s*-\s*([\d,]+)\s+of\s+([\d,]+)/);
    const data: SearchResult = {
      tournaments,
      page,
      hasMore: html.includes("pager-next"),
      total: display ? Number(display[3].replace(/,/g, "")) : tournaments.length,
    };
    if (cache.size >= 200) cache.delete(cache.keys().next().value!);
    cache.set(url, { at: Date.now(), data });
    return Response.json(data);
  } catch {
    return Response.json(
      { error: "Could not load tournaments from PDGA. Try again or add a tournament manually." },
      { status: 502 },
    );
  }
}
