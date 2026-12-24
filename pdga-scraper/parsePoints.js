function decode(value) {
  return String(value ?? "")
    .replace(/&amp;/g, "&")
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function divisionCode(label) {
  return decode(label).split("·")[0].trim().toUpperCase();
}

function classFromHeading(heading) {
  if (/^professional$/i.test(heading)) return "pro";
  if (/^amateur$/i.test(heading)) return "amateur";
  return "";
}

export function parseCountry(html) {
  const location = html.match(/<li class="location">[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
  const parts = decode(location?.[1] ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 1] : "";
}

export function parseSeasonTotals(html) {
  const year = Number(html.match(/<h3>(\d{4}) Season Totals<\/h3>/i)?.[1] ?? 0);
  const block = html.match(/Season Totals<\/h3>([\s\S]*?)(?:<h3>\d{4} Tournament Results<\/h3>|$)/i)?.[1] ?? "";
  const byDivision = [];
  let currentClass = "";
  let amateurTotal = 0;
  let proTotal = 0;
  const sections = block.split(/<h4>/i).slice(1);
  for (const section of sections) {
    const heading = decode(section.slice(0, Math.max(0, section.search(/<\/h4>/i))));
    currentClass = classFromHeading(heading) || currentClass;
    for (const row of section.matchAll(
      /<td class="division">([\s\S]*?)<\/td>\s*<td class="tournament-count">(\d+)<\/td>\s*<td class="points">([\s\S]*?)<\/td>/gi,
    )) {
      byDivision.push({
        division: divisionCode(row[1]),
        class: currentClass || (divisionCode(row[1]).startsWith("FP") || divisionCode(row[1]).startsWith("MP") || /^(MPO|FPO)$/.test(divisionCode(row[1])) ? "pro" : "amateur"),
        events: Number(row[2]) || 0,
        points: Number(decode(row[3])) || 0,
      });
    }
    const total = section.match(/<tr class="totals[\s\S]*?<td class="points">([\s\S]*?)<\/td>/i);
    if (total && currentClass === "amateur") amateurTotal = Number(decode(total[1])) || 0;
    if (total && currentClass === "pro") proTotal = Number(decode(total[1])) || 0;
  }
  if (!amateurTotal) {
    amateurTotal = byDivision.filter((row) => row.class === "amateur").reduce((sum, row) => sum + row.points, 0);
  }
  if (!proTotal) {
    proTotal = byDivision.filter((row) => row.class === "pro").reduce((sum, row) => sum + row.points, 0);
  }
  return { year, amateurTotal, proTotal, byDivision };
}

export function parseResults(html, parseResultDate) {
  const start = html.search(/<h3>\d{4} Tournament Results<\/h3>/i);
  const block = start >= 0 ? html.slice(start) : html;
  const results = [];
  const sections = block.split(/<h4>/i);
  for (const [index, section] of sections.entries()) {
    const heading = index === 0 ? "" : decode(section.slice(0, Math.max(0, section.search(/<\/h4>/i))));
    const division = heading.includes("·") ? divisionCode(heading) : "";
    for (const match of section.matchAll(
      /<td class="place">([\s\S]*?)<\/td>\s*<td class="points">([\s\S]*?)<\/td>\s*<td class="tournament"><a href="\/tour\/event\/(\d+)[^"]*"[^>]*>([\s\S]*?)<\/a><\/td>\s*<td class="tier">([\s\S]*?)<\/td>\s*<td class="dates"[^>]*>([\s\S]*?)<\/td>/gi,
    )) {
      results.push({
        eventId: match[3],
        place: decode(match[1]),
        points: Number(decode(match[2])) || 0,
        name: decode(match[4]),
        tier: decode(match[5]),
        date: parseResultDate(decode(match[6])),
        division,
        location: "",
      });
    }
  }
  return results;
}
