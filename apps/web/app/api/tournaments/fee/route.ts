import { parsePdgaDates, validDate } from "@/lib/desiredTournaments";

type DivisionFee = { division: string; name: string; fee: number };
type FeeResult = { divisions: DivisionFee[]; source?: string; registrationUrl?: string };

const cache = new Map<string, { at: number; data: FeeResult }>();

function decode(value: string) {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (match, entity: string) => {
      if (entity[0] === "#") {
        const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
      }
      return ({ amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " } as Record<string, string>)[entity.toLowerCase()] ?? match;
    })
    .replace(/\s+/g, " ")
    .trim();
}

async function load(url: string) {
  const response = await fetch(url, {
    headers: {
      Accept: "text/html",
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Tournament request failed (${response.status}).`);
  return response.text();
}

async function findEvent(name: string, date: string) {
  const params = new URLSearchParams({
    OfficialName: name,
    "date_filter[min][date]": date,
    "date_filter[max][date]": date,
  });
  const html = await load(`https://www.pdga.com/tour/search?${params}`);
  for (const row of html.matchAll(/<tr\b[^>]*\btid-(\d+)[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells: Record<string, string> = {};
    for (const cell of row[2].matchAll(/<td\b[^>]*class="[^"]*views-field-(\w+)[^"]*"[^>]*>([\s\S]*?)<\/td>/gi)) {
      cells[cell[1]] = decode(cell[2]);
    }
    const dates = parsePdgaDates(cells.StartDate ?? "");
    if (cells.OfficialName?.toLowerCase() === name.toLowerCase() && dates?.date === date) return row[1];
  }
  return "";
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  let id = query.get("id") ?? "";
  const name = (query.get("name") ?? "").trim().slice(0, 300);
  const date = query.get("date") ?? "";
  if (id && !/^\d+$/.test(id)) return Response.json({ error: "Invalid tournament." }, { status: 400 });
  if (!id && (!name || !validDate(date))) return Response.json({ divisions: [] });

  const key = id || `${name.toLowerCase()}|${date}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < 30 * 60 * 1000) return Response.json(cached.data);

  try {
    if (!id) id = await findEvent(name, date);
    let data: FeeResult = { divisions: [] };
    if (id) {
      const event = await load(`https://www.pdga.com/tour/event/${id}`);
      const registration = event.match(/<li\b[^>]*class="[^"]*online-registration[^"]*"[\s\S]*?<a\b[^>]*href="([^"]+)"/i)?.[1];
      if (registration) {
        const url = new URL(decode(registration), "https://www.pdga.com");
        if (url.protocol === "https:") data = { divisions: [], registrationUrl: url.toString() };
        const match = url.pathname.match(/^\/tournaments?\/([^/]+)/i);
        if (["www.discgolfscene.com", "discgolfscene.com"].includes(url.hostname) && match) {
          const source = `https://www.discgolfscene.com/tournament/${match[1]}`;
          const page = await load(source);
          const table = page.match(/<table\b[^>]*class="[^"]*tournament-division-list[^"]*"[^>]*>([\s\S]*?)<\/table>/i)?.[1] ?? "";
          const divisions: DivisionFee[] = [];
          for (const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
            const cells = [...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => decode(cell[1]));
            if (cells.length < 3) continue;
            const division = cells[0].toUpperCase();
            if (division === "NP" || /\bnot playing\b/i.test(cells[1])) continue;
            const price = cells[cells.length - 1];
            const amount = price.match(/^(?:US\s*)?\$\s*([\d,]+(?:\.\d{1,2})?)(?:\s*USD)?$/i);
            if (amount) divisions.push({ division, name: cells[1], fee: Number(amount[1].replace(/,/g, "")) });
            else if (/^free$/i.test(price)) divisions.push({ division, name: cells[1], fee: 0 });
          }
          data = { divisions, source, registrationUrl: data.registrationUrl };
        }
      }
    }
    if (cache.size >= 300) cache.delete(cache.keys().next().value!);
    cache.set(key, { at: Date.now(), data });
    return Response.json(data);
  } catch {
    return Response.json({ divisions: [], error: "Could not load the entry fee." }, { status: 502 });
  }
}
