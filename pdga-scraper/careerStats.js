function decode(value) {
  return String(value ?? "")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function placement(value) {
  const match = String(value ?? "").trim().match(/^(?:T\s*)?(\d+)(?:st|nd|rd|th)?\*?$/i);
  return match ? Number(match[1]) : 0;
}

function eventTier(event) {
  const tier = String(event.tier ?? "").trim().toUpperCase();
  if (!tier.includes("/")) return tier;
  const division = String(event.division ?? "").trim().toUpperCase();
  if (!division) return tier;
  const [pro, amateur] = tier.split("/").map((part) => part.trim());
  return /^(MP|FP)/.test(division) ? pro : amateur;
}

export function buildCareerStats(pdgaNumber, careerResults, detailsHtml, parseDate) {
  const best = new Map();
  for (const event of careerResults) {
    const tier = eventTier(event);
    const place = placement(event.place);
    if (!tier || !place) continue;
    const previous = best.get(tier);
    if (!previous || place < previous.place || (place === previous.place && event.date > previous.date)) {
      best.set(tier, {
        tier,
        place,
        name: event.name,
        date: event.date,
        division: event.division || "",
      });
    }
  }

  const stats = {
    pdgaNumber: String(pdgaNumber),
    bestFinishes: [...best.values()],
    updatedAt: new Date().toISOString(),
  };

  const tables = [...String(detailsHtml ?? "").matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)]
    .map((match) => match[0])
    .filter((table) => /<th\b[^>]*class="round-rating"/i.test(table));

  if (tables.length) {
    let highestRound = null;
    let thousandRatedRounds = 0;
    for (const table of tables) {
      for (const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
        const cells = {};
        for (const cell of row[1].matchAll(/<td\b[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/td>/gi)) {
          cells[cell[1].split(/\s+/)[0]] = decode(cell[2]);
        }
        const raw = cells["round-rating"] ?? "";
        if (!/^\d+$/.test(raw)) continue;
        const rating = Number(raw);
        if (rating <= 0) continue;
        if (rating >= 1000) thousandRatedRounds += 1;
        if (!highestRound || rating > highestRound.rating) {
          highestRound = {
            rating,
            name: cells.tournament ?? "",
            date: parseDate(cells.date ?? ""),
            round: cells.round ?? "",
            division: cells.division ?? "",
          };
        }
      }
    }
    stats.highestRound = highestRound;
    stats.thousandRatedRounds = thousandRatedRounds;
  } else if (
    detailsHtml &&
    (detailsHtml.includes("player-info") || detailsHtml.includes("Current Rating")) &&
    !/round-rating/i.test(detailsHtml)
  ) {
    // A player with no rated rounds has no ratings detail table.
    stats.highestRound = null;
    stats.thousandRatedRounds = 0;
  }

  return stats;
}
