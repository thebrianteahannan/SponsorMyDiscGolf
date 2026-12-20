import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { SocialLinks } from "@/lib/types";

const execFileAsync = promisify(execFile);

function decode(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#064;/g, "@")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

async function curlText(url: string) {
  const { stdout } = await execFileAsync(
    "curl",
    [
      "-sL",
      "--max-time",
      "12",
      "-A",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      "-H",
      "Accept: text/html,application/xhtml+xml",
      "-H",
      "Accept-Language: en-US,en;q=0.9",
      "-H",
      "Sec-Fetch-Dest: document",
      "-H",
      "Sec-Fetch-Mode: navigate",
      "-H",
      "Sec-Fetch-Site: none",
      url,
    ],
    { maxBuffer: 3_000_000 },
  );
  return stdout;
}

function nameParts(name: string) {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((part) => part.length >= 2);
}

function handleCandidates(name: string, keywords: string) {
  const parts = nameParts(name);
  const joined = parts.join("");
  const handles = [
    joined,
    parts.join("."),
    parts.join("_"),
    parts.length > 1 ? `${parts[0]}${parts[parts.length - 1]}` : "",
    ...keywords
      .toLowerCase()
      .split(/[^a-z0-9._]+/)
      .filter((token) => token.length >= 3 && token !== "brian" && token !== "hannan"),
  ];
  return [...new Set(handles.filter((handle) => handle.length >= 3))];
}

function pageText(html: string) {
  const title = decode(html.match(/<title>([^<]+)/)?.[1] ?? "");
  const og = decode(html.match(/property="og:title" content="([^"]+)"/)?.[1] ?? "");
  const nickname = html.match(/"nickname":"([^"]+)"/)?.[1] ?? "";
  const uniqueId = html.match(/"uniqueId":"([^"]+)"/)?.[1] ?? "";
  return `${title} ${og} ${nickname} ${uniqueId}`.toLowerCase();
}

function matchesPerson(html: string, name: string, handle: string) {
  const hay = pageText(html);
  const parts = nameParts(name);
  const last = parts[parts.length - 1] ?? "";
  if (name && hay.includes(name.toLowerCase())) return true;
  if (last && hay.includes(last) && hay.includes(handle.toLowerCase())) return true;
  return false;
}

async function probeHandle(network: keyof SocialLinks, handle: string, name: string) {
  const urls: Record<string, string> = {
    instagram: `https://www.instagram.com/${handle}/`,
    tiktok: `https://www.tiktok.com/@${handle}`,
    youtube: `https://www.youtube.com/@${handle}`,
    facebook: `https://www.facebook.com/${handle}`,
    website: "",
  };
  const url = urls[network];
  if (!url) return "";
  try {
    const html = await curlText(url);
    if (!html || html.length < 500) return "";
    if (!matchesPerson(html, name, handle)) return "";
    if (network === "instagram") return `https://www.instagram.com/${handle}/`;
    if (network === "tiktok") return `https://www.tiktok.com/@${handle}`;
    if (network === "youtube") return `https://www.youtube.com/@${handle}`;
    if (network === "facebook") return `https://www.facebook.com/${handle}`;
  } catch {
    return "";
  }
  return "";
}

async function findNetwork(network: keyof SocialLinks, handles: string[], name: string) {
  for (const handle of handles) {
    const url = await probeHandle(network, handle, name);
    if (url) return url;
  }
  return "";
}

function parseYoutubeSearch(html: string) {
  const hits: Array<{ title: string; url: string }> = [];
  for (const match of html.matchAll(
    /"channelRenderer":\{"channelId":"[^"]+".*?"title":\{"simpleText":"([^"]+)".*?"canonicalBaseUrl":"(\/@[^"]+)"/g,
  )) {
    hits.push({ title: match[1], url: `https://www.youtube.com${match[2]}` });
  }
  return hits;
}

async function searchYoutube(name: string, keywords: string) {
  try {
    const html = await curlText(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} ${keywords} disc golf`.trim())}`,
    );
    const last = nameParts(name).at(-1) ?? "";
    const hit = parseYoutubeSearch(html).find((item) => {
      const hay = `${item.title} ${item.url}`.toLowerCase();
      return hay.includes(name.toLowerCase()) || (last && hay.includes(last));
    });
    return hit?.url ?? "";
  } catch {
    return "";
  }
}

export async function findSocialLinks(input: {
  name: string;
  hometown?: string;
  keywords?: string;
  pdgaNumber?: string;
}): Promise<{ socials: SocialLinks; found: string[] }> {
  const name = input.name.trim();
  const keywords = input.keywords?.trim() ?? "";
  const handles = handleCandidates(name || keywords, keywords);

  const socials: SocialLinks = {
    instagram: "",
    youtube: "",
    tiktok: "",
    facebook: "",
    website: "",
  };

  const [instagram, tiktok, youtubeHandle, facebook, youtubeSearch] = await Promise.all([
    findNetwork("instagram", handles, name || keywords),
    findNetwork("tiktok", handles, name || keywords),
    findNetwork("youtube", handles, name || keywords),
    findNetwork("facebook", handles, name || keywords),
    searchYoutube(name || keywords, keywords),
  ]);

  socials.instagram = instagram;
  socials.tiktok = tiktok;
  socials.facebook = facebook;
  socials.youtube = youtubeHandle || youtubeSearch;

  const found = (Object.keys(socials) as Array<keyof SocialLinks>).filter((key) => socials[key]);
  return { socials, found };
}
