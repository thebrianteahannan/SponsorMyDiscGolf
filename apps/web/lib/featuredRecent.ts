import type { FeaturedResult } from "@/lib/featuredTypes";
import { stateAbbrFrom } from "@/lib/usStates";

const DAY = 86400000;

function decode(value: string) {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&middot;/gi, "·")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

export function tierWeight(tier: string) {
  const weights: Record<string, number> = {
    M: 100, XM: 100, ES: 80, A: 55, XA: 40, B: 30, XB: 20, C: 15, XC: 10, L: 5,
  };
  return Math.max(0, ...String(tier || "").toUpperCase().split(/[/-]/).map((part) => weights[part.trim()] ?? 0));
}

async function getHtml(url: string) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`PDGA request failed (${response.status}).`);
  return response.text();
}

function endDate(value: string) {
  const parts = value.split(/\s+-\s+/);
  const last = parts.at(-1)?.trim() ?? "";
  const year = last.match(/\d{4}/)?.[0];
  const month = parts[0]?.match(/[A-Za-z]+/)?.[0];
  const text = /^\d{1,2},/.test(last) ? `${month} ${last}` : /\d{4}/.test(last) ? last : `${last}, ${year ?? ""}`;
  const time = Date.parse(`${text} 00:00:00 UTC`);
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 10) : "";
}

function parseResults(html: string, event: { name: string; date: string; tier: string }): FeaturedResult[] {
  const locations = new Map<string, string>();
  for (const match of html.matchAll(/id="player-details-(\d+)"[^>]*>([\s\S]*?)<\/span>/gi)) {
    const lines = match[2].split(/<br\s*\/?>/i).map(decode).filter(Boolean);
    locations.set(match[1], lines.at(-1) ?? "");
  }
  const results: FeaturedResult[] = [];
  const sections = [...html.matchAll(/<h3 class="division" id="([^"]+)">/gi)];
  sections.forEach((section, index) => {
    const start = section.index ?? 0;
    const end = sections[index + 1]?.index ?? html.length;
    const division = decode(section[1]);
    for (const row of html.slice(start, end).matchAll(/<tr class="(?:odd|even)">([\s\S]*?)<\/tr>/gi)) {
      const body = row[1];
      const place = decode(body.match(/<td[^>]*class="place"[^>]*>([\s\S]*?)<\/td>/i)?.[1] ?? "");
      const rank = Number(place.replace(/^T|T$/gi, ""));
      if (!rank || rank > 10) continue;
      const pdgaNumber = body.match(/class="pdga-number">\s*(\d+)\s*</i)?.[1] ?? "";
      const name = decode(body.match(/class="player"[^>]*>\s*<a\b[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? "");
      const parts = (locations.get(pdgaNumber) ?? "").split(",").map((part) => part.trim()).filter(Boolean);
      if (!pdgaNumber || !name || !/^(united states|us|usa|united states of america)$/i.test(parts.at(-1) ?? "")) continue;
      parts.pop();
      const state = stateAbbrFrom(parts.at(-1) ?? "");
      if (!state) continue;
      const city = parts.slice(0, -1).join(", ");
      results.push({
        pdgaNumber,
        name,
        hometown: city ? `${city}, ${state}` : state,
        rating: Number(decode(body.match(/class="player-rating[^"]*"[^>]*>([\s\S]*?)<\/td>/i)?.[1] ?? "")) || 0,
        division,
        event: event.name,
        date: event.date,
        tier: event.tier,
        place: String(rank),
      });
    }
  });
  return results;
}

/** Collect a bounded set of recent tournament results without restarting the player import. */
export async function collectRecentFeaturedResults(now = new Date()): Promise<FeaturedResult[]> {
  const today = now.toISOString().slice(0, 10);
  const start = new Date(now.getTime() - 14 * DAY).toISOString().slice(0, 10);
  const deadline = Date.now() + 90000;
  const events = new Map<string, { id: string; name: string; date: string; tier: string }>();

  try {
    for (let page = 0; page < 30 && Date.now() < deadline; page++) {
      const html = await getHtml(
        `https://www.pdga.com/tour/search?date_filter%5Bmin%5D%5Bdate%5D=${start}&date_filter%5Bmax%5D%5Bdate%5D=${today}&page=${page}`,
      );
      let found = 0;
      for (const row of html.matchAll(/<tr class="[^"]*\btid-(\d+)\b[^"]*"[^>]*>([\s\S]*?)<\/tr>/gi)) {
        found++;
        const cells = new Map<string, string>();
        for (const cell of row[2].matchAll(/<td class="views-field views-field-(\w+)"[^>]*>([\s\S]*?)<\/td>/gi)) {
          cells.set(cell[1], decode(cell[2]));
        }
        const tier = cells.get("Tier") ?? "";
        const date = endDate(cells.get("StartDate") ?? "");
        if (!/United States$/i.test(cells.get("Location") ?? "")) continue;
        if (tier === "L" || !date || date > today || date < start) continue;
        events.set(row[1], { id: row[1], name: cells.get("OfficialName") ?? "", date, tier });
      }
      const displaying = html.match(/Displaying\s+\d+\s+-\s+(\d+)\s+of\s+(\d+)/);
      if (!found || (displaying && Number(displaying[1]) >= Number(displaying[2]))) break;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  } catch (error) {
    console.error("Could not list recent tournaments for featured players:", error);
  }

  const queue = [...events.values()]
    .sort((a, b) => tierWeight(b.tier) - tierWeight(a.tier) || b.date.localeCompare(a.date))
    .slice(0, 120);
  const results: FeaturedResult[] = [];
  let next = 0;
  let blocked = false;
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (next < queue.length && Date.now() < deadline && !blocked) {
        const event = queue[next++];
        try {
          const html = await getHtml(`https://www.pdga.com/tour/event/${event.id}`);
          results.push(...parseResults(html, event));
        } catch (error) {
          if (error instanceof Error && /\((403|429)\)/.test(error.message)) blocked = true;
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }),
  );
  return results;
}
