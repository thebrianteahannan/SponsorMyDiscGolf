import type { LivePlayer } from "@/lib/pdgaLive";
import { stateAbbrFrom } from "@/lib/usStates";

function decode(value: string) {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isUnitedStates(value: string) {
  const country = value.trim().toLowerCase();
  return country === "united states" || country === "us" || country === "usa" || country === "united states of america";
}

function hometownFromLocation(location: string) {
  const parts = location.split(",").map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return null;
  if (isUnitedStates(parts.at(-1) ?? "")) parts.pop();
  else if (parts.length >= 3) return null;
  const abbr = stateAbbrFrom(parts.at(-1) ?? "");
  if (!abbr) return null;
  const city = parts.slice(0, -1).join(", ");
  return city ? `${city}, ${abbr}` : abbr;
}

function tooltipLocation(html: string, pdgaNumber: string) {
  const match = html.match(new RegExp(`id="player-details-${pdgaNumber}"[^>]*>([\\s\\S]*?)</span>`, "i"));
  if (!match) return "";
  const lines = match[1]
    .replace(/<br\s*\/?>/gi, "\n")
    .split("\n")
    .map((line) => decode(line))
    .filter(Boolean);
  return lines.at(-1) ?? "";
}

function numberedPlayerFromRow(row: string, html: string, division: string) {
  const pdgaNumber = (row.match(/class="pdga-number">\s*(\d+)\s*</i)?.[1] ?? "").trim();
  const name = decode(row.match(/class="player"[^>]*>\s*<a\b[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? "");
  if (!pdgaNumber || !name) return null;
  const hometown = hometownFromLocation(tooltipLocation(html, pdgaNumber));
  const player: LivePlayer | null = hometown
    ? {
        pdgaNumber,
        name,
        hometown,
        rating: Number(decode(row.match(/class="player-rating[^"]*"[^>]*>([\s\S]*?)<\/td>/i)?.[1] ?? "")) || 0,
        division,
      }
    : null;
  return { pdgaNumber, player };
}

export function parseEventResultsHtml(html: string) {
  const players: LivePlayer[] = [];
  const seen = new Set<string>();
  let numbered = 0;
  const sections = [...html.matchAll(/<h3 class="division" id="([^"]+)">/gi)];
  for (let index = 0; index < sections.length; index += 1) {
    const division = decode(sections[index][1] ?? "");
    const start = sections[index].index ?? 0;
    const end = sections[index + 1]?.index ?? html.length;
    const section = html.slice(start, end);
    for (const row of section.matchAll(/<tr class="(?:odd|even)">([\s\S]*?)<\/tr>/gi)) {
      const parsed = numberedPlayerFromRow(row[1] ?? "", html, division);
      if (!parsed || seen.has(parsed.pdgaNumber)) continue;
      seen.add(parsed.pdgaNumber);
      numbered += 1;
      if (parsed.player) players.push(parsed.player);
    }
  }
  return { numbered, players };
}
