import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { SocialLinks } from "@/lib/types";

const execFileAsync = promisify(execFile);

type SearchHit = {
  title: string;
  url: string;
  snippet: string;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decode(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function tokensFrom(name: string, keywords: string) {
  return `${name} ${keywords}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3);
}

function lastName(name: string) {
  const parts = name.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return parts.length > 1 ? parts[parts.length - 1] : "";
}

async function curlText(url: string) {
  const { stdout } = await execFileAsync(
    "curl",
    [
      "-sL",
      "--max-time",
      "15",
      "-A",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      "-H",
      "Accept-Language: en-US,en;q=0.9",
      url,
    ],
    { maxBuffer: 3_000_000 },
  );
  return stdout;
}

function citeToUrl(cite: string) {
  const cleaned = decode(cite).replace(/\s+/g, " ").trim();
  const parts = cleaned
    .replace(/^https?:\/\//, "")
    .split("›")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return "";
  const host = parts[0].replace(/^www\./, "");
  const path = parts.slice(1).join("/");
  return path ? `https://${host}/${path}` : `https://${host}`;
}

function parseBrave(html: string): SearchHit[] {
  const cites = [...html.matchAll(/<cite class="snippet-url[\s\S]*?<\/cite>/g)].map((match) =>
    decode(match[0].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(),
  );
  const titles = [...html.matchAll(/class="title search-snippet-title[^"]*"[^>]*>([\s\S]*?)<\/div>/g)].map(
    (match) => decode(match[0].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(),
  );
  return cites.map((cite, index) => ({
    title: titles[index] ?? "",
    url: citeToUrl(cite),
    snippet: "",
  }));
}

async function searchBrave(query: string) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const html = await curlText(
      `https://search.brave.com/search?q=${encodeURIComponent(query)}`,
    );
    if (html.includes("snippet-url") || html.includes("search-snippet-title")) {
      return parseBrave(html);
    }
    await sleep(1200 * (attempt + 1));
  }
  return [];
}

function parseYoutubeSearch(html: string): SearchHit[] {
  const hits: SearchHit[] = [];
  for (const match of html.matchAll(
    /"(?:ownerText|shortBylineText)":\{"runs":\[\{"text":"([^"]+)".*?"url":"(\/@[^"]+)"/g,
  )) {
    hits.push({
      title: match[1],
      url: `https://www.youtube.com${match[2]}`,
      snippet: "",
    });
  }
  for (const match of html.matchAll(
    /"channelRenderer":\{"channelId":"[^"]+".*?"title":\{"simpleText":"([^"]+)".*?"canonicalBaseUrl":"(\/@[^"]+)"/g,
  )) {
    hits.push({
      title: match[1],
      url: `https://www.youtube.com${match[2]}`,
      snippet: "",
    });
  }
  return hits;
}

async function searchYoutube(query: string) {
  const html = await curlText(
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
  );
  return parseYoutubeSearch(html);
}

function scoreHit(hit: SearchHit, name: string, keywords: string, hometown: string) {
  const hay = `${hit.title} ${hit.url} ${hit.snippet}`.toLowerCase();
  const tokens = tokensFrom(name, keywords);
  let score = tokens.filter((token) => hay.includes(token)).length;
  if (name && hay.includes(name.toLowerCase())) score += 4;
  if (lastName(name) && hay.includes(lastName(name))) score += 3;
  if (hometown && hay.includes(hometown.toLowerCase().split(",")[0] ?? "")) score += 1;
  if (hay.includes("disc golf") || hay.includes("pdga")) score += 2;
  if (/\/p\/|\/reel\/|\/watch\?|\/posts\//.test(hit.url)) score -= 3;
  return score;
}

function normalizeNetworkUrl(network: keyof SocialLinks, raw: string) {
  try {
    const parsed = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    const host = parsed.hostname.replace(/^www\./, "");
    const parts = parsed.pathname.split("/").filter(Boolean);

    if (network === "instagram" && host.endsWith("instagram.com")) {
      const handle = parts[0] === "stories" ? parts[1] : parts[0];
      if (!handle || ["p", "reel", "reels", "popular", "explore"].includes(handle)) return "";
      return `https://www.instagram.com/${handle}/`;
    }
    if (network === "youtube" && host.endsWith("youtube.com")) {
      if (parts[0]?.startsWith("@")) return `https://www.youtube.com/${parts[0]}`;
      if (["channel", "c", "user"].includes(parts[0] ?? "") && parts[1]) {
        return `https://www.youtube.com/${parts[0]}/${parts[1]}`;
      }
      return "";
    }
    if (network === "tiktok" && host.endsWith("tiktok.com") && parts[0]?.startsWith("@")) {
      return `https://www.tiktok.com/${parts[0]}`;
    }
    if (network === "facebook" && host.endsWith("facebook.com")) {
      if (!parts[0] || ["sharer", "watch", "reel", "share", "posts"].includes(parts[0])) return "";
      return `https://www.facebook.com/${parts[0]}`;
    }
    if (network === "website") {
      const skip = ["instagram.com", "youtube.com", "tiktok.com", "facebook.com", "pdga.com", "wikipedia.org"];
      if (skip.some((item) => host === item || host.endsWith(`.${item}`))) return "";
      return `https://${host}`;
    }
    return "";
  } catch {
    return "";
  }
}

function pickBest(
  network: keyof SocialLinks,
  hits: SearchHit[],
  name: string,
  keywords: string,
  hometown: string,
) {
  const ranked = hits
    .map((hit) => ({
      url: normalizeNetworkUrl(network, hit.url),
      score: scoreHit(hit, name, keywords, hometown),
    }))
    .filter((item) => item.url && item.score >= 3)
    .sort((a, b) => b.score - a.score);
  return ranked[0]?.url ?? "";
}

async function verifyYoutube(url: string, name: string, keywords: string) {
  if (!url) return "";
  try {
    const html = await curlText(url);
    const title = html.match(/<title>([^<]+)/)?.[1]?.toLowerCase() ?? "";
    const tokens = tokensFrom(name, keywords);
    if (tokens.some((token) => title.includes(token) || html.toLowerCase().includes(token))) {
      return url;
    }
  } catch {
    return "";
  }
  return "";
}

export async function findSocialLinks(input: {
  name: string;
  hometown?: string;
  keywords?: string;
  pdgaNumber?: string;
}): Promise<{ socials: SocialLinks; found: string[] }> {
  const name = input.name.trim();
  const keywords = input.keywords?.trim() ?? "";
  const hometown = input.hometown?.trim() ?? "";
  const query = [`"${name || keywords}"`, keywords, hometown, "disc golf", input.pdgaNumber]
    .filter(Boolean)
    .join(" ");

  const socials: SocialLinks = {
    instagram: "",
    youtube: "",
    tiktok: "",
    facebook: "",
    website: "",
  };

  const [webHits, youtubeHits] = await Promise.all([
    searchBrave(query),
    searchYoutube(`${name || keywords} ${keywords} disc golf`.trim()),
  ]);

  socials.instagram = pickBest("instagram", webHits, name, keywords, hometown);
  socials.tiktok = pickBest("tiktok", webHits, name, keywords, hometown);
  socials.facebook = pickBest("facebook", webHits, name, keywords, hometown);
  socials.website = pickBest("website", webHits, name, keywords, hometown);
  socials.youtube =
    pickBest("youtube", [...youtubeHits, ...webHits], name, keywords, hometown) ||
    "";
  socials.youtube = await verifyYoutube(socials.youtube, name, keywords);

  const found = (Object.keys(socials) as Array<keyof SocialLinks>).filter(
    (key) => socials[key],
  );
  return { socials, found };
}
