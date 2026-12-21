import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { EMPTY_FOLLOWERS, type SocialFollowers, type SocialLinks } from "@/lib/types";

const execFileAsync = promisify(execFile);

function decode(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#064;/g, "@")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

export async function curlText(url: string, userAgent?: string) {
  const { stdout } = await execFileAsync(
    "curl",
    [
      "-sL",
      "--max-time",
      "5",
      "-A",
      userAgent ||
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

export function nameParts(name: string) {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((part) => part.length >= 2);
}

export function nameTokens(name: string) {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export type VetContext = {
  name: string;
  hometown: string;
  pdgaNumber: string;
  aliases?: string[];
};

function pushHandle(handles: string[], value: string) {
  const handle = value.replace(/[^a-z0-9._]/g, "");
  if (handle.length >= 3) handles.push(handle);
}

export function handleCandidates(name: string, keywords: string) {
  const tokens = nameTokens(name);
  const parts = tokens.filter((part) => part.length >= 2);
  const first = parts[0] ?? "";
  const last = parts.at(-1) ?? "";
  const middle = tokens.length >= 3 ? tokens.slice(1, -1) : [];
  const middleJoined = middle.join("");
  const middleInitials = middle.map((part) => part[0]).join("");
  const firstInitial = first[0] ?? "";
  const handles: string[] = [];

  pushHandle(handles, parts.join(""));
  pushHandle(handles, parts.join("."));
  pushHandle(handles, parts.join("_"));
  if (first && last && first !== last) {
    pushHandle(handles, `${firstInitial}${last}`);
    pushHandle(handles, `${firstInitial}.${last}`);
    pushHandle(handles, `${firstInitial}_${last}`);
  }
  if (first && last && middleJoined) {
    pushHandle(handles, `${first}${middleJoined}${last}`);
    pushHandle(handles, `${first}.${middleJoined}.${last}`);
    pushHandle(handles, `${first}_${middleJoined}_${last}`);
    pushHandle(handles, `${first}${middleInitials}${last}`);
    pushHandle(handles, `${firstInitial}${middleInitials}${last}`);
    pushHandle(handles, `${firstInitial}.${middleInitials}.${last}`);
    pushHandle(handles, `${firstInitial}${middleInitials}_${last}`);
  }
  pushHandle(handles, parts.join("") ? `${parts.join("")}dg` : "");
  pushHandle(handles, parts.join("") ? `${parts.join("")}_dg` : "");
  pushHandle(handles, parts.join("") ? `${parts.join("")}discgolf` : "");
  for (const token of keywords.toLowerCase().split(/[^a-z0-9._]+/).filter((item) => item.length >= 3)) {
    pushHandle(handles, token);
  }
  return [...new Set(handles)];
}

export function canonicalHandles(name: string) {
  return new Set(handleCandidates(name, "").filter((handle) => !/(dg|discgolf)$/.test(handle)));
}

export function pageText(html: string) {
  const title = decode(html.match(/<title>([^<]+)/)?.[1] ?? "");
  const og = decode(html.match(/property="og:title" content="([^"]+)"/)?.[1] ?? "");
  const description = decode(html.match(/property="og:description" content="([^"]+)"/)?.[1] ?? "");
  const biography = decode(html.match(/"biography":"([^"]*)"/)?.[1] ?? "");
  const signature = decode(html.match(/"signature":"([^"]*)"/)?.[1] ?? "");
  const nickname = html.match(/"nickname":"([^"]+)"/)?.[1] ?? "";
  const uniqueId = html.match(/"uniqueId":"([^"]+)"/)?.[1] ?? "";
  return `${title} ${og} ${description} ${biography} ${signature} ${nickname} ${uniqueId}`.toLowerCase();
}

export function identityText(html: string) {
  const title = decode(html.match(/<title>([^<]+)/)?.[1] ?? "");
  const og = decode(html.match(/property="og:title" content="([^"]+)"/)?.[1] ?? "");
  const nickname = html.match(/"nickname":"([^"]+)"/)?.[1] ?? "";
  return `${title} ${og} ${nickname}`.toLowerCase();
}

export function hasFullName(text: string, name: string) {
  const parts = nameParts(name);
  return parts.length > 0 && parts.every((part) => text.includes(part));
}

export function namesCompatible(text: string, name: string) {
  if (hasFullName(text, name)) return true;
  const tokens = nameTokens(name);
  const parts = tokens.filter((part) => part.length >= 2);
  if (parts.length < 2) return false;
  const first = parts[0];
  const last = parts.at(-1) ?? "";
  if (!text.includes(last)) return false;
  const middleInitials = tokens.length >= 3 ? tokens.slice(1, -1).map((part) => part[0]).join("") : "";
  const initials = `${first[0] ?? ""}${middleInitials}`;
  if (initials.length < 2) return false;
  const compact = text.replace(/[^a-z0-9]+/g, " ");
  return new RegExp(`\\b${initials}\\b`).test(compact) || text.replace(/[^a-z0-9]+/g, "").includes(`${initials}${last}`);
}

function hometownTokens(hometown: string) {
  return hometown
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((part) => part.length >= 3 && !["the", "and"].includes(part));
}

export function corroborates(html: string, context: VetContext) {
  const hay = pageText(html);
  if (/disc\s*golf|discgolf|\bpdga\b/.test(hay)) return true;
  if (context.pdgaNumber && hay.includes(context.pdgaNumber)) return true;
  const towns = hometownTokens(context.hometown);
  return towns.length > 0 && towns.every((token) => hay.includes(token));
}

export function vetProfile(html: string, handle: string, context: VetContext, requireEvidence: boolean) {
  if (!hasFullName(identityText(html), context.name)) return false;
  if (corroborates(html, context)) return true;
  if (requireEvidence) return false;
  return canonicalHandles(context.name).has(handle.toLowerCase());
}

function matchScore(html: string, handle: string, context: VetContext) {
  let score = 0;
  if (corroborates(html, context)) score += 10;
  if (handle.toLowerCase() === nameParts(context.name).join("")) score += 5;
  if (canonicalHandles(context.name).has(handle.toLowerCase())) score += 3;
  return score;
}

export function profileUrl(network: keyof SocialLinks, handle: string) {
  if (network === "instagram") return `https://www.instagram.com/${handle}/`;
  if (network === "tiktok") return `https://www.tiktok.com/@${handle}`;
  if (network === "youtube") return `https://www.youtube.com/@${handle}`;
  if (network === "facebook") return `https://www.facebook.com/${handle}`;
  return "";
}

export function normalizeSocialUrl(url: string) {
  try {
    const parsed = new URL(url.trim());
    parsed.hash = "";
    parsed.search = "";
    return parsed.toString().replace(/\/$/, "").toLowerCase();
  } catch {
    return url.trim().replace(/\/$/, "").toLowerCase();
  }
}

function parseCount(raw: string) {
  const match = raw.replace(/,/g, "").trim().match(/^([\d.]+)\s*([KMB])?$/i);
  if (!match) return 0;
  const value = Number(match[1]);
  const unit = (match[2] || "").toUpperCase();
  if (unit === "K") return Math.round(value * 1_000);
  if (unit === "M") return Math.round(value * 1_000_000);
  if (unit === "B") return Math.round(value * 1_000_000_000);
  return Math.round(value);
}

function decodeUrl(value: string) {
  return decode(value)
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\\//g, "/");
}

function usablePhoto(url: string) {
  const photoUrl = decodeUrl(url);
  if (!photoUrl.startsWith("http")) return "";
  if (/anonymous_profile_pic|YW5vbnltb3VzX3Byb2ZpbGVfcGlj|default_profile|profile_pic_default/i.test(photoUrl)) {
    return "";
  }
  return photoUrl;
}

export function parseSocialPhoto(html: string) {
  const og = usablePhoto(html.match(/property="og:image" content="([^"]+)"/)?.[1] ?? "");
  if (og) return og;
  const tiktok = usablePhoto(
    html.match(/"avatarLarger":"([^"]+)"/)?.[1] ?? html.match(/"avatarMedium":"([^"]+)"/)?.[1] ?? "",
  );
  if (tiktok) return tiktok;
  return usablePhoto(
    html.match(/"profile_pic_url_hd":"([^"]+)"/)?.[1] ?? html.match(/"profile_pic_url":"([^"]+)"/)?.[1] ?? "",
  );
}

export function parseFollowers(network: keyof SocialLinks, html: string) {
  if (network === "instagram") {
    const json =
      html.match(/\\?"followers?_count\\?":(\d+)/) ?? html.match(/\\?"edge_followed_by\\?":\{\\?"count\\?":(\d+)/);
    return json ? Number(json[1]) : parseCount(html.match(/([\d,.]+)\s+Followers/i)?.[1] ?? "");
  }
  if (network === "tiktok") return Number(html.match(/"followerCount":"?(\d+)"?/)?.[1] ?? 0);
  if (network === "youtube") {
    const start = Math.max(html.indexOf('"pageHeaderViewModel":{'), html.indexOf('"c4TabbedHeaderRenderer":{'));
    const labeled = (start >= 0 ? html.slice(start, start + 8000) : "").match(
      /(?:accessibilityLabel|simpleText)":"([\d,.]+)\s*(million|thousand|billion|[KMB])?\s+subscribers/i,
    );
    if (!labeled) return 0;
    const unit = { thousand: "K", million: "M", billion: "B" }[labeled[2]?.toLowerCase() ?? ""] ?? labeled[2] ?? "";
    return parseCount(`${labeled[1]}${unit}`);
  }
  if (network === "facebook") return parseCount(html.match(/([\d,.]+[KMB]?)\s+(?:followers|likes)/i)?.[1] ?? "");
  return 0;
}

async function probeHandle(
  network: keyof SocialLinks,
  handle: string,
  context: VetContext,
  requireEvidence = false,
) {
  const url = profileUrl(network, handle);
  if (!url) return null;
  try {
    const html = await curlText(url);
    if (!html || html.length < 500) return null;
    if (!vetProfile(html, handle, context, requireEvidence)) return null;
    return {
      url,
      followers: parseFollowers(network, html),
      photoUrl: parseSocialPhoto(html),
      score: matchScore(html, handle, context),
    };
  } catch {
    return null;
  }
}

async function vetUrl(network: keyof SocialLinks, url: string, context: VetContext, requireEvidence: boolean) {
  try {
    const html = await curlText(url);
    if (!html || html.length < 500) return null;
    const handle = url.split("/").filter(Boolean).at(-1)?.replace(/^@/, "") ?? "";
    if (!vetProfile(html, handle, context, requireEvidence)) return null;
    return {
      url,
      followers: parseFollowers(network, html),
      photoUrl: parseSocialPhoto(html),
      score: matchScore(html, handle, context),
    };
  } catch {
    return null;
  }
}

async function followersForUrl(network: keyof SocialLinks, url: string) {
  if (!url || network === "website") return 0;
  try {
    return parseFollowers(network, await curlText(url));
  } catch {
    return 0;
  }
}

export async function lookupSocialFollowers(network: keyof SocialLinks, url: string) {
  const trimmed = url.trim();
  if (!trimmed || network === "website") return 0;
  const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return followersForUrl(network, href);
}

export async function lookupSocialPhoto(network: keyof SocialLinks, url: string) {
  const trimmed = url.trim();
  if (!trimmed || network === "website") return "";
  const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return parseSocialPhoto(await curlText(href));
  } catch {
    return "";
  }
}

export async function findSocialPhoto(socials: SocialLinks) {
  for (const network of ["instagram", "youtube", "tiktok", "facebook"] as const) {
    if (!socials[network]) continue;
    const photoUrl = await lookupSocialPhoto(network, socials[network]);
    if (photoUrl) return photoUrl;
  }
  return "";
}

async function findNetworkMatches(
  network: keyof SocialLinks,
  handles: string[],
  context: VetContext,
  requireEvidence = false,
) {
  const matches: Array<{ url: string; followers: number; photoUrl: string; score: number }> = [];
  for (const handle of handles) {
    const found = await probeHandle(network, handle, context, requireEvidence);
    if (found && !matches.some((item) => normalizeSocialUrl(item.url) === normalizeSocialUrl(found.url))) {
      matches.push(found);
    }
  }
  return matches.sort((a, b) => b.score - a.score);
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

async function searchYoutubeMatches(context: VetContext, keywords: string, requireEvidence: boolean) {
  try {
    const html = await curlText(
      `https://www.youtube.com/results?search_query=${encodeURIComponent(`${context.name} ${keywords} disc golf`.trim())}`,
    );
    const hits = parseYoutubeSearch(html).filter((item) =>
      hasFullName(`${item.title} ${item.url}`.toLowerCase(), context.name),
    );
    const vetted = [];
    for (const hit of hits) {
      const found = await vetUrl("youtube", hit.url, context, requireEvidence);
      if (found) vetted.push(found);
    }
    return vetted.sort((a, b) => b.score - a.score);
  } catch {
    return [];
  }
}

function uniqueUrls(urls: string[]) {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const url of urls) {
    const key = normalizeSocialUrl(url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(url);
  }
  return unique;
}

export async function findSocialLinks(input: {
  name: string;
  hometown?: string;
  keywords?: string;
  pdgaNumber?: string;
}): Promise<{
  socials: SocialLinks;
  socialFollowers: SocialFollowers;
  photoUrl: string;
  found: string[];
  alternatives: Record<keyof SocialLinks, string[]>;
}> {
  const name = input.name.trim();
  const keywords = input.keywords?.trim() ?? "";
  const context: VetContext = {
    name: name || keywords,
    hometown: input.hometown?.trim() ?? "",
    pdgaNumber: input.pdgaNumber?.replace(/\D/g, "") ?? "",
  };
  const handles = handleCandidates(context.name, keywords);

  const [instagram, tiktok, youtubeHandle, facebook, youtubeSearch] = await Promise.all([
    findNetworkMatches("instagram", handles, context),
    findNetworkMatches("tiktok", handles, context),
    findNetworkMatches("youtube", handles, context),
    findNetworkMatches("facebook", handles, context),
    searchYoutubeMatches(context, keywords, false),
  ]);

  const youtubeMatches = [...youtubeHandle, ...youtubeSearch].sort((a, b) => b.score - a.score);
  const youtubeUrls = uniqueUrls(youtubeMatches.map((item) => item.url));
  const alternatives: Record<keyof SocialLinks, string[]> = {
    instagram: instagram.map((item) => item.url),
    youtube: youtubeUrls,
    tiktok: tiktok.map((item) => item.url),
    facebook: facebook.map((item) => item.url),
    website: [],
  };

  const socials: SocialLinks = {
    instagram: alternatives.instagram[0] ?? "",
    youtube: alternatives.youtube[0] ?? "",
    tiktok: alternatives.tiktok[0] ?? "",
    facebook: alternatives.facebook[0] ?? "",
    website: "",
  };

  const youtubeFollowers =
    youtubeMatches.find((item) => normalizeSocialUrl(item.url) === normalizeSocialUrl(socials.youtube))
      ?.followers ?? (socials.youtube ? await followersForUrl("youtube", socials.youtube) : 0);

  const socialFollowers: SocialFollowers = {
    ...EMPTY_FOLLOWERS,
    instagram: instagram[0]?.followers ?? 0,
    youtube: youtubeFollowers,
    tiktok: tiktok[0]?.followers ?? 0,
    facebook: facebook[0]?.followers ?? 0,
  };

  const found = (Object.keys(socials) as Array<keyof SocialLinks>).filter((key) => socials[key]);
  const photoUrl =
    instagram[0]?.photoUrl ||
    youtubeMatches.find((item) => item.photoUrl)?.photoUrl ||
    tiktok[0]?.photoUrl ||
    facebook[0]?.photoUrl ||
    (await findSocialPhoto(socials));
  return { socials, socialFollowers, photoUrl, found, alternatives };
}

export async function findSocialAlternative(input: {
  name: string;
  hometown?: string;
  keywords?: string;
  pdgaNumber?: string;
  network: keyof SocialLinks;
  exclude?: string[];
}): Promise<{ url: string; followers: number; alternatives: string[] }> {
  const name = input.name.trim();
  const keywords = input.keywords?.trim() ?? "";
  const context: VetContext = {
    name: name || keywords,
    hometown: input.hometown?.trim() ?? "",
    pdgaNumber: input.pdgaNumber?.replace(/\D/g, "") ?? "",
  };
  const handles = handleCandidates(context.name, keywords);
  const exclude = input.exclude ?? [];

  let matches: Array<{ url: string; followers: number; photoUrl: string; score: number }> = [];
  if (input.network === "youtube") {
    const [handlesFound, searchFound] = await Promise.all([
      findNetworkMatches("youtube", handles, context, true),
      searchYoutubeMatches(context, keywords, true),
    ]);
    matches = [...handlesFound, ...searchFound].sort((a, b) => b.score - a.score);
  } else if (input.network !== "website") {
    matches = await findNetworkMatches(input.network, handles, context, true);
  }

  const skipped = new Set(exclude.map(normalizeSocialUrl).filter(Boolean));
  const alternatives = matches.filter((item) => !skipped.has(normalizeSocialUrl(item.url)));
  const chosen = alternatives[0];
  const followers =
    chosen?.followers || (chosen?.url ? await followersForUrl(input.network, chosen.url) : 0);
  return {
    url: chosen?.url ?? "",
    followers,
    alternatives: alternatives.map((item) => item.url),
  };
}
