import {
  canonicalHandles,
  corroborates,
  curlText,
  handleCandidates,
  identityText,
  nameTokens,
  namesCompatible,
  normalizeSocialUrl,
  pageText,
  parseFollowers,
  parseSocialPhoto,
  profileUrl,
  type VetContext,
} from "@/lib/findSocials";

export type SocialCandidate = {
  network: "facebook" | "instagram" | "youtube" | "tiktok" | "website";
  url: string;
  followers: number;
  photoUrl: string;
  reason: string;
};

const SEARCH_NETWORKS = ["facebook", "instagram", "youtube"] as const;

function networkLabel(network: string) {
  return network === "youtube" ? "YouTube" : `${network[0].toUpperCase()}${network.slice(1)}`;
}

function decode(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#064;/g, "@")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

const SKIP_EMAIL_DOMAIN =
  /@(pdga\.com|facebook\.com|fb\.com|instagram\.com|youtube\.com|google\.com|gstatic\.com|sentry\.io|wixpress\.com|example\.com|email\.com)$/i;

export function extractPublicEmail(html: string) {
  const decoded = decode(html)
    .replace(/\[at\]|\(at\)/gi, "@")
    .replace(/\[dot\]|\(dot\)/gi, ".");
  const mailto = decoded.match(/mailto:([^"'?\s>]+)/i)?.[1] ?? "";
  const matches = [mailto, ...[...decoded.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((match) => match[0])];
  for (const raw of matches) {
    const email = raw.trim().replace(/^mailto:/i, "").split("?")[0]?.toLowerCase() ?? "";
    if (!email.includes("@") || SKIP_EMAIL_DOMAIN.test(email)) continue;
    if (/noreply|no-reply|donotreply|privacy@|support@/i.test(email)) continue;
    return email;
  }
  return "";
}

function scraperUrl() {
  return process.env.PDGA_SCRAPER_URL || "http://127.0.0.1:4310";
}

async function fetchHtml(url: string) {
  try {
    const html = await curlText(url);
    if (html && html.length > 500) return html;
  } catch {
    // Profile pages are checked with curl only.
  }
  return "";
}

async function fetchSearchPages(urls: string[]) {
  const pages = new Map<string, string>();
  try {
    const response = await fetch(`${scraperUrl()}/fetch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ urls }),
      signal: AbortSignal.timeout(50000),
    });
    const data = (await response.json()) as { pages?: Array<{ url?: string; html?: string }> };
    for (const page of data.pages ?? []) {
      if (page.url) pages.set(page.url, page.html ?? "");
    }
  } catch {
    // Fall back to curl if the scraper is unavailable.
  }
  for (const url of urls) {
    if (pages.get(url)) continue;
    try {
      pages.set(url, await curlText(url));
    } catch {
      pages.set(url, "");
    }
  }
  return pages;
}

function extractLinks(html: string) {
  const decoded = decode(html).replace(/\\\//g, "/");
  return [
    ...decoded.matchAll(/https?:\/\/(?:www\.)?(?:instagram\.com|youtube\.com|facebook\.com|tiktok\.com|udisc\.com)\/[^\s"'<>\\]+/gi),
  ].map((match) => match[0].replace(/[),.;]+$/, ""));
}

function networkFromUrl(url: string): SocialCandidate["network"] | "" {
  if (/instagram\.com/i.test(url)) return "instagram";
  if (/youtube\.com|youtu\.be/i.test(url)) return "youtube";
  if (/facebook\.com|fb\.com/i.test(url)) return "facebook";
  if (/tiktok\.com/i.test(url)) return "tiktok";
  return "";
}

function handleFromUrl(url: string) {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (/youtube\.com/i.test(parsed.hostname)) {
      const handle = parts.find((part) => part.startsWith("@")) ?? parts.at(-1) ?? "";
      return handle.replace(/^@/, "");
    }
    if (/tiktok\.com/i.test(parsed.hostname)) return (parts[0] ?? "").replace(/^@/, "");
    if (["p", "reel", "watch", "share", "groups", "events", "photo.php"].includes(parts[0] ?? "")) return "";
    return (parts[0] ?? "").replace(/^@/, "");
  } catch {
    return "";
  }
}

function cleanProfileUrl(network: SocialCandidate["network"], url: string) {
  const handle = handleFromUrl(url);
  if (!handle || /^(share|sharer|login|watch|results|explore)$/i.test(handle)) return "";
  if (network === "youtube") return `https://www.youtube.com/@${handle.replace(/^@/, "")}`;
  return profileUrl(network, handle) || url.split("?")[0];
}

function aliasHandles(context: VetContext) {
  return (context.aliases ?? [])
    .map((alias) => alias.trim().replace(/^@/, "").toLowerCase())
    .filter((alias) => alias.length >= 3 && !alias.includes(" "));
}

function udiscHandles(html: string, context: VetContext) {
  const handles = new Set<string>();
  for (const match of html.matchAll(/@([A-Za-z0-9._]{3,30})/g)) handles.add(match[1]);
  for (const match of html.matchAll(/udisc\.com\/(?:users|disc-golfers|players)\/([A-Za-z0-9._-]+)/gi)) {
    handles.add(match[1]);
  }
  const aliases = new Set(aliasHandles(context));
  return [...handles].filter((handle) => {
    const lower = handle.toLowerCase();
    return namePartsMatch(lower, context.name) || canonicalHandles(context.name).has(lower) || aliases.has(lower);
  });
}

function namePartsMatch(handle: string, name: string) {
  const joined = name.toLowerCase().replace(/[^a-z0-9]+/g, "");
  return joined.length >= 3 && handle.replace(/[^a-z0-9]+/g, "").includes(joined);
}

function candidateScore(
  candidate: SocialCandidate,
  context: VetContext,
  sharedHandles: Set<string>,
) {
  const handle = handleFromUrl(candidate.url).toLowerCase();
  let score = Math.log10((candidate.followers || 0) + 1);
  if (candidate.reason.includes("disc golf")) score += 20;
  if (aliasHandles(context).includes(handle)) score += 40;
  const tokens = nameTokens(context.name);
  if (tokens.length >= 3) {
    const initials = tokens.map((part) => part[0]).join("");
    const compact = handle.replace(/[^a-z0-9]+/g, "");
    if (compact.includes(initials) || compact.includes(`${tokens[0]}${tokens.slice(1, -1).map((part) => part[0]).join("")}${tokens.at(-1)}`)) {
      score += 12;
    }
  }
  if (sharedHandles.has(handle)) score += 8;
  if (canonicalHandles(context.name).has(handle)) score += 4;
  if (handle === context.name.toLowerCase().replace(/[^a-z0-9]+/g, "")) score += 3;
  return score;
}

function reasonFor(html: string, handle: string, context: VetContext, sharedHandles: Set<string>) {
  if (corroborates(html, context)) return "Name and disc golf details match";
  if (aliasHandles(context).includes(handle.toLowerCase())) return "Matches a username you entered";
  if (namesCompatible(identityText(html), context.name) || namesCompatible(pageText(html), context.name)) {
    return "Name matches the player";
  }
  if (sharedHandles.has(handle.toLowerCase())) return "Same handle as another matched account";
  if (canonicalHandles(context.name).has(handle.toLowerCase())) return "Handle matches the player name";
  return "";
}

async function vetCandidate(
  network: SocialCandidate["network"],
  url: string,
  context: VetContext,
  sharedHandles: Set<string>,
) {
  const clean = cleanProfileUrl(network, url);
  if (!clean) return null;
  const html = await fetchHtml(clean);
  if (!html || html.length < 500) return null;
  const handle = handleFromUrl(clean);
  const aliasMatch = aliasHandles(context).includes(handle.toLowerCase());
  const nameMatch =
    namesCompatible(identityText(html), context.name) || namesCompatible(pageText(html), context.name);
  const blocked = /^(error|log in|login|instagram|facebook)\b/i.test(identityText(html).trim());
  if (!nameMatch && (!aliasMatch || blocked)) return null;
  const reason = reasonFor(html, handle, context, sharedHandles);
  if (!reason) return null;
  return {
    network,
    url: clean,
    followers: parseFollowers(network, html),
    photoUrl: parseSocialPhoto(html),
    reason,
    html,
  };
}

function searchUrls(context: VetContext, missing: Array<(typeof SEARCH_NETWORKS)[number]>) {
  const name = `"${context.name}"`;
  const place = context.hometown.split(",")[0]?.trim() ?? "";
  const urls = [`https://www.bing.com/search?q=${encodeURIComponent(`${name} disc golf udisc`)}`];
  if (missing.includes("instagram")) {
    urls.push(`https://www.bing.com/search?q=${encodeURIComponent(`${name} ${place} disc golf instagram`.trim())}`);
  }
  if (missing.includes("youtube")) {
    urls.push(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${context.name} disc golf`)}`);
  }
  if (missing.includes("facebook")) {
    urls.push(`https://www.bing.com/search?q=${encodeURIComponent(`${name} ${place} facebook`.trim())}`);
  }
  for (const alias of aliasHandles(context).slice(0, 3)) {
    urls.push(`https://www.bing.com/search?q=${encodeURIComponent(`${alias} ${context.name} facebook instagram youtube`)}`);
  }
  return urls;
}

export type SocialSearchProgress = {
  source: "facebook" | "instagram" | "youtube" | "web" | "email";
  message: string;
};

export async function findSocialCandidates(
  input: {
    name: string;
    hometown?: string;
    pdgaNumber?: string;
    aliases?: string[];
    needEmail?: boolean;
  },
  onProgress?: (progress: SocialSearchProgress) => void,
): Promise<{ candidates: SocialCandidate[]; photoUrl: string; contactEmail: string }> {
  const context: VetContext = {
    name: input.name.trim(),
    hometown: input.hometown?.trim() ?? "",
    pdgaNumber: input.pdgaNumber?.replace(/\D/g, "") ?? "",
    aliases: (input.aliases ?? []).map((alias) => alias.trim()).filter(Boolean),
  };
  if (!context.name) return { candidates: [], photoUrl: "", contactEmail: "" };

  let contactEmail = "";
  const considerEmail = (html: string) => {
    if (!contactEmail) contactEmail = extractPublicEmail(html);
  };

  const aliasNames = (context.aliases ?? []).filter((alias) => alias.includes(" "));
  const sharedHandles = new Set(
    [
      ...aliasHandles(context),
      ...canonicalHandles(context.name),
      ...handleCandidates(context.name, ""),
      ...aliasNames.flatMap((alias) => handleCandidates(alias, "")),
    ].map((handle) => handle.toLowerCase()),
  );

  const found: Array<SocialCandidate & { html: string }> = [];
  for (const network of SEARCH_NETWORKS) {
    onProgress?.({
      source: network,
      message: `Trying ${networkLabel(network)} handles from the player name${aliasHandles(context).length ? " and aliases" : ""}.`,
    });
    for (const handle of sharedHandles) {
      const url = profileUrl(network, handle);
      if (!url) continue;
      const candidate = await vetCandidate(network, url, context, sharedHandles);
      if (candidate && !found.some((item) => normalizeSocialUrl(item.url) === normalizeSocialUrl(candidate.url))) {
        found.push(candidate);
        considerEmail(candidate.html);
      }
    }
  }

  const missing = SEARCH_NETWORKS.filter((network) => !found.some((item) => item.network === network));
  if (missing.length) {
    onProgress?.({
      source: "web",
      message: `Searching the web for ${missing.map(networkLabel).join(", ")} profiles.`,
    });
    const pages = await fetchSearchPages(searchUrls(context, missing));
    const searchHtml = [...pages.values()].join("\n");
    considerEmail(searchHtml);
    for (const handle of udiscHandles(searchHtml, context)) sharedHandles.add(handle.toLowerCase());
    for (const link of extractLinks(searchHtml)) {
      const network = networkFromUrl(link);
      if (network !== "facebook" && network !== "instagram" && network !== "youtube") continue;
      if (!missing.includes(network) || found.some((item) => item.network === network)) continue;
      const candidate = await vetCandidate(network, link, context, sharedHandles);
      if (candidate && !found.some((item) => item.network === network)) {
        found.push(candidate);
        considerEmail(candidate.html);
      }
    }
    for (const network of missing) {
      if (found.some((item) => item.network === network)) continue;
      for (const handle of sharedHandles) {
        const url = profileUrl(network, handle);
        if (!url) continue;
        const candidate = await vetCandidate(network, url, context, sharedHandles);
        if (candidate) {
          found.push(candidate);
          considerEmail(candidate.html);
          break;
        }
      }
    }
  }

  const confirmedHandles = new Set(found.map((item) => handleFromUrl(item.url).toLowerCase()).filter(Boolean));
  if (found.length) {
    onProgress?.({
      source: "web",
      message: "Following links from the accounts already matched.",
    });
  }
  for (const item of found) {
    for (const link of extractLinks(item.html)) {
      const network = networkFromUrl(link);
      if (network !== "tiktok" && network !== "website" && network !== "facebook" && network !== "instagram" && network !== "youtube") {
        continue;
      }
      if (network === "website") continue;
      const clean = cleanProfileUrl(network, link);
      if (!clean || found.some((entry) => normalizeSocialUrl(entry.url) === normalizeSocialUrl(clean))) continue;
      const candidate = await vetCandidate(network, clean, context, confirmedHandles);
      if (candidate) {
        found.push(candidate);
        considerEmail(candidate.html);
      }
    }
  }

  const best = SEARCH_NETWORKS.map((network) => {
    const matches = found.filter((item) => item.network === network);
    matches.sort((a, b) => candidateScore(b, context, confirmedHandles) - candidateScore(a, context, confirmedHandles));
    return matches[0];
  }).filter(Boolean) as Array<SocialCandidate & { html: string }>;

  const extras = found.filter(
    (item) =>
      (item.network === "tiktok" || item.network === "website") &&
      !best.some((entry) => entry.network === item.network),
  );

  const candidates = [...best, ...extras].map(({ html: _html, ...candidate }) => candidate);
  if (input.needEmail !== false && !contactEmail) {
    onProgress?.({
      source: "email",
      message: "Looking for a public email on the web.",
    });
    const emailPages = await fetchSearchPages([
      `https://www.bing.com/search?q=${encodeURIComponent(`"${context.name}" disc golf email`)}`,
    ]);
    considerEmail([...emailPages.values()].join("\n"));
  }
  return {
    candidates,
    photoUrl: candidates.find((item) => item.photoUrl)?.photoUrl ?? "",
    contactEmail,
  };
}
