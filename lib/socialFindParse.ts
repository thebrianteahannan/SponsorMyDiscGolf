import { parseCountLike } from "@/lib/socialFindParseCount";
import type { SocialFindNetwork } from "@/lib/socialFindTypes";

const BRANDS = [
  "jomez",
  "pro tour",
  "innova",
  "discraft",
  "dynamic discs",
  "latitude 64",
  "mvp disc",
  "axiom discs",
  "udisc",
  "pdga",
  "trash panda",
  "discmania",
  "kastaplast",
  "prodigy disc",
  "gateway disc",
  "westside discs",
  "foundation",
  "another round",
  "go throw",
  "bodanza",
  "armory disc",
  "tour life",
  "gk pro",
  "discgolfguy",
  "disc golf guy",
  "dogerton",
  "stepwise",
  "blitzdg",
  "disc golf with molt",
  "rip disc golf",
  "overthrow",
  "urban disc golf",
  "ace run",
  "mdg media",
  "greatest media",
  "disc golf world",
  "disc golf strong",
  "discgolfmonthly",
  "media",
  "productions",
  "podcast",
];

export type YoutubeChannelHit = {
  title: string;
  handle: string;
  url: string;
  followers: number;
};

function decode(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\\u0026/g, "&");
}

export function youtubeSearchUrl(query: string) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAg%253D%253D`;
}

export function parseYoutubeChannels(html: string): YoutubeChannelHit[] {
  const hits: YoutubeChannelHit[] = [];
  const pattern =
    /"channelRenderer":\{"channelId":"[^"]+","title":\{"simpleText":"([^"]+)".*?"canonicalBaseUrl":"(\/@[^"]+)".*?"videoCountText":\{"accessibility":\{"accessibilityData":\{"label":"([^"]+)"\}\}/g;
  for (const match of html.matchAll(pattern)) {
    const handle = match[2].replace(/^\/@/, "");
    if (!handle) continue;
    hits.push({
      title: decode(match[1]),
      handle,
      url: `https://www.youtube.com/@${handle}`,
      followers: parseCountLike(match[3]),
    });
  }
  return hits;
}

export function parseYoutubeChannelPage(html: string) {
  const title = decode(html.match(/property="og:title" content="([^"]+)"/)?.[1] ?? html.match(/<title>([^<]+)/)?.[1] ?? "")
    .replace(/\s+-\s+YouTube$/i, "")
    .trim();
  const bio = decode(html.match(/property="og:description" content="([^"]+)"/)?.[1] ?? "");
  const photoUrl = html.match(/property="og:image" content="([^"]+)"/)?.[1] ?? "";
  return { title, bio, photoUrl };
}

export function looksLikeDiscGolf(text: string) {
  return /disc\s*golf|discgolf|\bpdga\b|\bfpo\b|\bmpo\b/i.test(text);
}

export function isBrandAccount(name: string, bio = "") {
  const hay = `${name} ${bio}`.toLowerCase();
  return BRANDS.some((token) => name.toLowerCase().includes(token)) || /\bhighlights\b/i.test(hay);
}

export function personNameFrom(displayName: string) {
  return displayName
    .replace(/\b(disc golf|discgolf|official|channel|vlogs?|dg)\b/gi, " ")
    .replace(/[^A-Za-z0-9 .'-]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.'-]+|[\s.'-]+$/g, "")
    .trim();
}

export function looksLikePersonName(name: string) {
  const parts = name.split(/\s+/).filter((part) => /[A-Za-z]{2,}/.test(part));
  return parts.length >= 2 && parts.length <= 4;
}

export function pdgaNumberFrom(text: string) {
  return text.match(/\bpdga\s*#?\s*(\d{2,7})\b/i)?.[1] ?? text.match(/pdga\.com\/player\/(\d{2,7})/i)?.[1] ?? "";
}

export function handleFromSocialUrl(network: SocialFindNetwork, url: string) {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    if (network === "youtube" || network === "tiktok") {
      return (parts.find((part) => part.startsWith("@")) ?? parts[0] ?? "").replace(/^@/, "");
    }
    if (["p", "reel", "watch", "share", "groups", "events", "login", "popular"].includes(parts[0] ?? "")) return "";
    return (parts[0] ?? "").replace(/^@/, "");
  } catch {
    return "";
  }
}

export function profileUrlFor(network: SocialFindNetwork, handle: string) {
  const clean = handle.replace(/^@/, "").trim();
  if (!clean) return "";
  if (network === "instagram") return `https://www.instagram.com/${clean}/`;
  if (network === "tiktok") return `https://www.tiktok.com/@${clean}`;
  if (network === "youtube") return `https://www.youtube.com/@${clean}`;
  return `https://www.facebook.com/${clean}`;
}

export function linkedSocials(html: string) {
  const decoded = html.replace(/\\\//g, "/");
  const found: Array<{ network: SocialFindNetwork; url: string; handle: string }> = [];
  const seen = new Set<string>();
  const add = (network: SocialFindNetwork, raw: string) => {
    const handle = handleFromSocialUrl(network, raw.startsWith("http") ? raw : profileUrlFor(network, raw));
    if (!handle || /^(share|sharer|login|watch|results|explore|disc golf)$/i.test(handle)) return;
    const url = profileUrlFor(network, handle);
    const key = `${network}:${handle.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ network, url, handle });
  };
  for (const match of decoded.matchAll(/https?:\/\/(?:www\.)?instagram\.com\/[A-Za-z0-9._]+/gi)) add("instagram", match[0]);
  for (const match of decoded.matchAll(/https?:\/\/(?:www\.)?tiktok\.com\/@[A-Za-z0-9._]+/gi)) add("tiktok", match[0]);
  for (const match of decoded.matchAll(/https?:\/\/(?:www\.)?facebook\.com\/[A-Za-z0-9.]+/gi)) add("facebook", match[0]);
  return found;
}

export function accountId(network: SocialFindNetwork, handle: string) {
  return `${network}:${handle.toLowerCase()}`;
}
