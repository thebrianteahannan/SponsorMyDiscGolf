import { curlText, parseFollowers, parseSocialPhoto } from "@/lib/findSocials";
import { accountId, isBrandAccount, parseYoutubeChannelPage, youtubeSearchUrl } from "@/lib/socialFindParse";
import { parseCountLike } from "@/lib/socialFindParseCount";
import type { SocialFindNetwork } from "@/lib/socialFindTypes";

export type SocialLink = { network: SocialFindNetwork; url: string; handle: string };
export type WebResult = SocialLink & { title: string; snippet: string };
export type YoutubeHit = { title: string; handle: string; url: string; followers: number; description: string };

export function decodeText(value: string) {
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (all, entity: string) => {
    if (entity[0] === "#") {
      const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    }
    const named: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
    return named[entity.toLowerCase()] ?? all;
  });
}

function plain(value: string) {
  return decodeText(value.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

const RESERVED = new Set([
  "p", "reel", "reels", "stories", "story.php", "explore", "accounts", "tv", "direct", "about", "legal",
  "developer", "web", "_u", "groups", "events", "watch", "share", "sharer", "sharer.php", "login",
  "login.php", "logout", "photo", "photo.php", "photos", "videos", "video", "marketplace", "gaming",
  "help", "policies", "privacy", "hashtag", "public", "search", "results", "pages", "people", "plugins",
  "tr", "dialog", "permalink.php", "profile.php", "embed", "ajax", "rsrc.php", "ig_xsite_user_info",
  "popular", "tag", "music", "discover", "channel", "c", "user", "feed", "shorts", "playlist",
]);

export function socialLink(raw: string): SocialLink | null {
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = url.hostname.toLowerCase().replace(/^(www|m|mobile|web)\./, "");
    const parts = url.pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part));
    let network: SocialFindNetwork;
    if (host === "instagram.com") network = "instagram";
    else if (host === "facebook.com" || host === "fb.com") network = "facebook";
    else if (host === "tiktok.com") network = "tiktok";
    else if (host === "youtube.com") network = "youtube";
    else return null;

    if (network === "facebook" && parts[0] === "profile.php") {
      const id = url.searchParams.get("id");
      if (id && /^\d+$/.test(id)) {
        return { network, handle: id, url: `https://www.facebook.com/profile.php?id=${id}` };
      }
      return null;
    }
    if (network === "youtube") {
      if (parts[0] === "channel" && parts[1]) {
        return { network, handle: parts[1], url: `https://www.youtube.com/channel/${parts[1]}` };
      }
      if (parts[0]?.startsWith("@")) {
        const handle = parts[0].slice(1);
        return handle ? { network, handle, url: `https://www.youtube.com/@${handle}` } : null;
      }
      if (parts.length === 1 && !RESERVED.has(parts[0].toLowerCase())) {
        return { network, handle: parts[0], url: `https://www.youtube.com/${parts[0]}` };
      }
      return null;
    }
    if (network === "tiktok" && !parts[0]?.startsWith("@")) return null;
    const handle = (parts[0] ?? "").replace(/^@/, "").replace(/\.+$/, "");
    if (!handle || RESERVED.has(handle.toLowerCase())) return null;
    if (network === "instagram" && !/^[A-Za-z0-9._]+$/.test(handle)) return null;
    const urls = {
      instagram: `https://www.instagram.com/${handle}/`,
      facebook: `https://www.facebook.com/${handle}`,
      tiktok: `https://www.tiktok.com/@${handle}`,
    };
    return { network, handle, url: urls[network] };
  } catch {
    return null;
  }
}

function expand(text: string) {
  let value = decodeText(text);
  for (let i = 0; i < 2; i++) {
    value = value
      .replace(/\\+u002F/gi, "/")
      .replace(/\\+u0026/gi, "&")
      .replace(/\\+u003[dD]/g, "=")
      .replace(/\\+\//g, "/")
      .replace(/\\+n/g, "\n")
      .replace(/%([0-9a-f]{2})/gi, (all, hex: string) => {
        const code = parseInt(hex, 16);
        return code >= 32 && code < 127 ? String.fromCharCode(code) : all;
      });
  }
  return value;
}

export function extractSocialLinks(text: string, bio = ""): SocialLink[] {
  const found = new Map<string, SocialLink>();
  const add = (link: SocialLink | null) => {
    if (link && !isBrandAccount(link.handle.replace(/[._-]/g, " "))) {
      const id = accountId(link.network, link.handle);
      if (!found.has(id)) found.set(id, link);
    }
  };
  const decoded = expand(text);
  const pattern =
    /(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|facebook\.com|fb\.com|tiktok\.com|youtube\.com)\/[^\s"'<>\\),;\]}]+/gi;
  for (const match of decoded.matchAll(pattern)) {
    const link = socialLink(match[0]);
    if (link) add(link);
  }
  for (const match of bio.matchAll(
    /\b(instagram|insta|ig|facebook|fb|tiktok)\b[ \t]*(?:[:\-–—|]+)[ \t]*@?([A-Za-z0-9._]{3,50})/gi,
  )) {
    const label = match[1].toLowerCase();
    const handle = match[2];
    if (/^(https?|www|com|and|the|page|link|see|follow|coming)$/i.test(handle)) continue;
    const domain =
      label === "facebook" || label === "fb"
        ? "facebook.com/"
        : label === "tiktok"
          ? "tiktok.com/@"
          : "instagram.com/";
    add(socialLink(`https://www.${domain}${handle}`));
  }
  return [...found.values()];
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function walk(value: any, visit: (object: Record<string, any>) => void) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit);
    return;
  }
  visit(value);
  for (const child of Object.values(value)) walk(child, visit);
}

function youtubeData(html: string): any {
  const match = html.match(/ytInitialData\s*=\s*(\{[\s\S]*?\})\s*;\s*<\/script>/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

export async function searchYoutube(query: string, videos = false): Promise<YoutubeHit[]> {
  const url = videos
    ? `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
    : youtubeSearchUrl(query);
  const html = await curlText(url).catch(() => "");
  const data = youtubeData(html);
  const hits: YoutubeHit[] = [];
  walk(data, (object) => {
    if (object.channelRenderer) {
      const channel = object.channelRenderer;
      const path = channel.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl as string | undefined;
      const title = channel.title?.simpleText ?? "";
      const link = path ? socialLink(`https://www.youtube.com${path}`) : null;
      if (!link) return;
      const counts = [
        channel.videoCountText?.accessibility?.accessibilityData?.label,
        channel.videoCountText?.simpleText,
        channel.subscriberCountText?.simpleText,
      ].filter((value): value is string => typeof value === "string");
      const subscribers = counts.find((value) => /subscriber/i.test(value)) ?? "";
      hits.push({
        title,
        handle: link.handle,
        url: link.url,
        followers: parseCountLike(subscribers),
        description: (channel.descriptionSnippet?.runs ?? []).map((run: { text?: string }) => run.text ?? "").join(""),
      });
    }
    if (object.videoRenderer) {
      const video = object.videoRenderer;
      const owner = video.ownerText?.runs?.[0];
      const path = owner?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl as string | undefined;
      const link = path ? socialLink(`https://www.youtube.com${path}`) : null;
      if (!link) return;
      hits.push({
        title: owner.text ?? "",
        handle: link.handle,
        url: link.url,
        followers: 0,
        description: (video.title?.runs ?? []).map((run: { text?: string }) => run.text ?? "").join(""),
      });
    }
  });
  return hits;
}

async function youtubeAbout(html: string): Promise<string[]> {
  const data = youtubeData(html);
  let token = "";
  walk(data?.header, (object) => {
    if (!token && typeof object.continuationCommand?.token === "string") token = object.continuationCommand.token;
  });
  if (!token) return [];
  const key = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  const version = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1] ?? "2.20261222.00.00";
  try {
    const response = await fetch(
      `https://www.youtube.com/youtubei/v1/browse${key ? `?key=${encodeURIComponent(key)}` : ""}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          context: { client: { clientName: "WEB", clientVersion: version, hl: "en", gl: "US" } },
          continuation: token,
        }),
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!response.ok) return [];
    const result = await response.json();
    const links: string[] = [];
    walk(result, (object) => {
      const link = object.channelExternalLinkViewModel?.link;
      if (!link) return;
      if (typeof link.content === "string") links.push(link.content);
      walk(link.commandRuns, (child) => {
        const url = child.urlEndpoint?.url;
        if (typeof url === "string") {
          try {
            const parsed = new URL(url);
            links.push(parsed.searchParams.get("q") || url);
          } catch {
            // Ignore malformed links.
          }
        }
      });
    });
    return [...new Set(links)];
  } catch {
    return [];
  }
}

function meta(html: string, name: string) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs: Record<string, string> = {};
    for (const match of tag.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)) attrs[match[1].toLowerCase()] = match[2];
    // Instagram descriptions can contain unescaped quotation marks.
    if ((attrs.property || attrs.name) === name) return decodeText(attrs.content ?? "");
    if (new RegExp(`(?:property|name)="${name}"`, "i").test(tag)) {
      const content = tag.match(/\bcontent="([\s\S]*)"\s+(?:name|property)=/i);
      if (content) return decodeText(content[1]);
    }
  }
  return "";
}

function jsonField(html: string, field: string) {
  const normalized = html.replace(/\\+"/g, '"');
  const match = normalized.match(new RegExp(`"${field}":"([^"]*)"`));
  if (!match) return "";
  return match[1];
}

export type SocialProfile = {
  displayName: string;
  bio: string;
  photoUrl: string;
  followers: number;
  links: SocialLink[];
  canonical: SocialLink | null;
};

export async function readSocialProfile(
  network: SocialFindNetwork,
  url: string,
  details = true,
): Promise<SocialProfile | null> {
  let html = "";
  let links: SocialLink[] = [];
  if (network === "youtube") {
    html = await curlText(url).catch(() => "");
    if (!html) return null;
    const page = parseYoutubeChannelPage(html);
    const about = details ? await youtubeAbout(html) : [];
    const bio = decodeText(page.bio);
    links = extractSocialLinks(`${bio}\n${about.join("\n")}`, bio);
    if (details) {
      const hubs = [...new Set(
        [...`${bio}\n${about.join("\n")}`.matchAll(
          /(?:https?:\/\/)?(?:www\.)?(?:linktr\.ee|beacons\.ai|bio\.link|lnk\.bio|carrd\.co)\/[A-Za-z0-9._-]+/gi,
        )].map((match) => match[0]),
      )].slice(0, 1);
      for (const hub of hubs) {
        const hubHtml = await curlText(/^https?:/i.test(hub) ? hub : `https://${hub}`).catch(() => "");
        links.push(...extractSocialLinks(hubHtml));
      }
    }
    return {
      displayName: decodeText(page.title),
      bio,
      photoUrl: page.photoUrl,
      followers: parseFollowers(network, html),
      links: links.filter((link) => link.network !== "youtube"),
      canonical: null,
    };
  }

  if (network === "instagram") {
    const handle = socialLink(url)?.handle;
    if (!handle) return null;
    if (!details) {
      html = await curlText(`https://www.instagram.com/${handle}/embed/`, "Mozilla/5.0").catch(() => "");
      const followers = parseFollowers("instagram", html);
      if (followers > 0) {
        return {
          displayName: decodeText(jsonField(html, "full_name")),
          bio: "",
          photoUrl: parseSocialPhoto(html),
          followers,
          links: [],
          canonical: null,
        };
      }
    }
    html = await curlText(url, "facebookexternalhit/1.1").catch(() => "");
  } else if (network === "facebook") {
    html = await curlText(url, "facebookexternalhit/1.1").catch(() => "");
  } else {
    html = await curlText(url).catch(() => "");
  }
  if (!html || html.length < 400) return null;

  const title = meta(html, "og:title") || (network === "tiktok" ? jsonField(html, "nickname") : "");
  const description = meta(html, "og:description");
  const extra = meta(html, "description");
  let bio = extra.length > description.length ? extra : description;
  if (network === "tiktok") bio = jsonField(html, "signature").replace(/\\n/g, "\n");
  const followers = parseFollowers(network, html);
  if (!title && !followers) return null;
  if (/^(instagram|facebook|log in|login)$/i.test(title.trim())) return null;

  const displayName = title
    .replace(/\s*\(@[^)]*\).*$/, "")
    .replace(/\s+[|•·-]\s+(?:Instagram|Facebook|TikTok).*$/i, "")
    .replace(/\s+[|•].*$/, "")
    .trim();
  const canonicalUrl = meta(html, "og:url");
  const canonical = canonicalUrl ? socialLink(canonicalUrl) : null;
  links = extractSocialLinks(bio, bio);
  return {
    displayName,
    bio,
    photoUrl: parseSocialPhoto(html),
    followers,
    links,
    canonical: canonical?.network === network ? canonical : null,
  };
}

export function createWebSearch() {
  const failures = { yahoo: 0, duckduckgo: 0 };

  async function yahoo(query: string): Promise<WebResult[]> {
    const html = await curlText(`https://search.yahoo.co.jp/search?p=${encodeURIComponent(query)}`);
    const results: WebResult[] = [];
    for (const block of html.split('<div class="sw-CardBase">').slice(1)) {
      const href = block.match(/<a href="([^"]+)" class="sw-Card__titleInner"/)?.[1];
      if (!href) continue;
      const link = socialLink(decodeText(href));
      if (!link) continue;
      results.push({
        ...link,
        title: plain(block.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? ""),
        snippet: plain(block.match(/<p class="sw-Card__summary">([\s\S]*?)<\/p>/)?.[1] ?? ""),
      });
    }
    if (!html.includes("sw-CardBase")) throw new Error("Web search unavailable.");
    return results;
  }

  async function duckduckgo(query: string): Promise<WebResult[]> {
    const html = await curlText(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`);
    if (/bots use DuckDuckGo/i.test(html)) throw new Error("Web search unavailable.");
    const results: WebResult[] = [];
    for (const block of html.split('<div class="result ').slice(1)) {
      const anchor = block.match(/class="result__a" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      if (!anchor) continue;
      let href = decodeText(anchor[1]);
      try {
        const parsed = new URL(href, "https://duckduckgo.com");
        href = parsed.searchParams.get("uddg") || parsed.toString();
      } catch {
        continue;
      }
      const link = socialLink(href);
      if (!link) continue;
      results.push({
        ...link,
        title: plain(anchor[2]),
        snippet: plain(block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? ""),
      });
    }
    return results;
  }

  return async function search(query: string): Promise<WebResult[]> {
    for (const engine of ["yahoo", "duckduckgo"] as const) {
      if (failures[engine] >= 3) continue;
      try {
        const results = await (engine === "yahoo" ? yahoo(query) : duckduckgo(query));
        failures[engine] = 0;
        return results;
      } catch {
        failures[engine]++;
      }
    }
    return [];
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
