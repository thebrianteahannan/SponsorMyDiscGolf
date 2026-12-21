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
import { extractPublicEmail } from "@/lib/publicEmail";
import { runScraperJob } from "@/lib/scraperJobs";

export type SocialCandidate = {
  network: "facebook" | "instagram" | "youtube" | "tiktok" | "website";
  url: string;
  followers: number;
  photoUrl: string;
  reason: string;
};

const SEARCH_NETWORKS = ["facebook", "instagram", "youtube", "tiktok"] as const;

function networkLabel(network: string) {
  if (network === "youtube") return "YouTube";
  if (network === "tiktok") return "TikTok";
  return `${network[0].toUpperCase()}${network.slice(1)}`;
}

function decode(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#064;/g, "@")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function profileHtmlUsable(html: string, url = "") {
  if (!html || html.length < 500) return false;
  const title = (html.match(/<title>([^<]+)/)?.[1] ?? "").trim();
  if (/accounts\/login/i.test(html) && /instagram/i.test(html)) return false;
  if (/instagram\.com\/[^/]+\/embed/i.test(url)) {
    const handle = url.split("/").filter(Boolean).at(-2)?.replace(/^@/, "") ?? "";
    return (
      (html.includes("profile_pic_url") && html.includes("edge_followed_by")) ||
      (html.length > 5000 && Boolean(handle) && html.toLowerCase().includes(handle.toLowerCase()))
    );
  }
  if (/^(error|log in|login|instagram)\b/i.test(title)) return false;
  if (/^facebook\b/i.test(title)) {
    const handle = url.split("/").filter(Boolean).at(-1)?.replace(/^@/, "") ?? "";
    return Boolean(handle) && html.toLowerCase().includes(handle.toLowerCase()) && html.length > 20000;
  }
  return true;
}

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

async function fetchHtml(url: string, allowScraper = false) {
  let html = "";
  try {
    html = await curlText(url, /facebook\.com/i.test(url) ? IPHONE_UA : undefined);
  } catch {
    html = "";
  }
  const profileUsable = profileHtmlUsable(html, url);
  if (profileUsable && (!/instagram\.com/i.test(url) || parseFollowers("instagram", html))) {
    return html;
  }
  if (/instagram\.com/i.test(url)) {
    const handle = url.split("/").filter(Boolean).at(-1)?.replace(/^@/, "") ?? "";
    if (handle) {
      try {
        const embed = await curlText(`https://www.instagram.com/${handle}/embed/`, "Mozilla/5.0");
        if (profileHtmlUsable(embed, `https://www.instagram.com/${handle}/embed/`)) return embed;
      } catch {
        // Fall through to the profile page or scraper if the embed is unavailable.
      }
    }
  }
  if (profileUsable) return html;
  if (!allowScraper) return "";
  const scrapeUrl =
    /instagram\.com/i.test(url) && !/\/embed\/?$/i.test(url)
      ? `https://www.instagram.com/${url.split("/").filter(Boolean).at(-1)?.replace(/^@/, "")}/embed/`
      : url;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const pages = await fetchSearchPages([scrapeUrl]);
    const scraped = pages.get(scrapeUrl) || [...pages.values()][0] || "";
    if (profileHtmlUsable(scraped, scrapeUrl)) return scraped;
  }
  return "";
}

async function fetchSearchPages(urls: string[]) {
  const pages = new Map<string, string>();
  try {
    const job = await runScraperJob<{ pages?: Array<{ url?: string; html?: string }> }>(
      "fetch",
      { urls },
      70000,
    );
    for (const page of job.result?.pages ?? []) {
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
  const handle = handleFromUrl(clean);
  const aliasMatch = aliasHandles(context).includes(handle.toLowerCase());
  const html = await fetchHtml(
    clean,
    aliasMatch || network === "youtube" || network === "tiktok",
  );
  if (!html || html.length < 500) return null;
  if (network === "tiktok") {
    const uniqueId = html.match(/"uniqueId":"([^"]+)"/)?.[1] ?? "";
    if (!uniqueId || uniqueId.toLowerCase() !== handle.toLowerCase()) return null;
  }
  const nameMatch =
    namesCompatible(identityText(html), context.name) || namesCompatible(pageText(html), context.name);
  const blocked =
    /^(error|log in|login)\b/i.test(identityText(html).trim()) ||
    (/accounts\/login/i.test(html) && /instagram/i.test(html));
  if (!nameMatch && (!aliasMatch || blocked)) return null;
  if (aliasMatch && !html.toLowerCase().includes(handle.toLowerCase())) return null;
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
  if (missing.includes("tiktok")) {
    urls.push(`https://www.bing.com/search?q=${encodeURIComponent(`${name} ${place} disc golf tiktok`.trim())}`);
  }
  for (const alias of aliasHandles(context).slice(0, 3)) {
    urls.push(`https://www.bing.com/search?q=${encodeURIComponent(`${alias} ${context.name} facebook instagram youtube tiktok`)}`);
  }
  return urls;
}

export type SocialSearchProgress = {
  source: "facebook" | "instagram" | "youtube" | "tiktok" | "web" | "email";
  message: string;
  candidate?: SocialCandidate;
  contactEmail?: string;
};

export async function findSocialCandidates(
  input: {
    name: string;
    hometown?: string;
    pdgaNumber?: string;
    aliases?: string[];
    needEmail?: boolean;
    networks?: Array<(typeof SEARCH_NETWORKS)[number]>;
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
  const searchNetworks = SEARCH_NETWORKS.filter((network) =>
    input.networks?.length ? input.networks.includes(network) : true,
  );

  let contactEmail = "";
  const considerEmail = (html: string) => {
    if (contactEmail) return;
    contactEmail = extractPublicEmail(html, context.name);
    if (contactEmail) {
      onProgress?.({
        source: "email",
        message: "Found a public email",
        contactEmail,
      });
    }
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
  const remember = (candidate: SocialCandidate & { html: string }) => {
    if (found.some((item) => normalizeSocialUrl(item.url) === normalizeSocialUrl(candidate.url))) return false;
    found.push(candidate);
    considerEmail(candidate.html);
    const { html: _html, ...publicCandidate } = candidate;
    onProgress?.({
      source:
        candidate.network === "facebook" ||
        candidate.network === "instagram" ||
        candidate.network === "youtube" ||
        candidate.network === "tiktok"
          ? candidate.network
          : "web",
      message: `Found ${networkLabel(candidate.network)} account`,
      candidate: publicCandidate,
      contactEmail: contactEmail || undefined,
    });
    return true;
  };
  for (const network of searchNetworks) {
    onProgress?.({
      source: network,
      message: `Searching for ${networkLabel(network)} account...`,
    });
    for (const handle of sharedHandles) {
      const url = profileUrl(network, handle);
      if (!url) continue;
      const candidate = await vetCandidate(network, url, context, sharedHandles);
      if (candidate) remember(candidate);
    }
  }

  const missing = searchNetworks.filter((network) => !found.some((item) => item.network === network));
  if (missing.length) {
    const searchHtmlParts: string[] = [];
    const collectSearchHtml = async (urls: string[]) => {
      const pages = await fetchSearchPages(urls);
      const html = [...pages.values()].join("\n");
      searchHtmlParts.push(html);
      considerEmail(html);
      for (const handle of udiscHandles(html, context)) sharedHandles.add(handle.toLowerCase());
      return html;
    };
    const checkNetworkLinks = async (network: (typeof SEARCH_NETWORKS)[number], html: string) => {
      if (found.some((item) => item.network === network)) return;
      onProgress?.({
        source: network,
        message: `Checking ${networkLabel(network)} search results...`,
      });
      for (const link of extractLinks(html)) {
        if (networkFromUrl(link) !== network || found.some((item) => item.network === network)) continue;
        const candidate = await vetCandidate(network, link, context, sharedHandles);
        if (candidate) remember(candidate);
      }
    };

    onProgress?.({
      source: "web",
      message: "Searching the web for profile links...",
    });
    await collectSearchHtml([
      `https://www.bing.com/search?q=${encodeURIComponent(`"${context.name}" disc golf udisc`)}`,
    ]);

    for (const network of missing) {
      if (found.some((item) => item.network === network)) continue;
      onProgress?.({
        source: network,
        message: `Searching the web for ${networkLabel(network)} account...`,
      });
      const networkUrls = searchUrls(context, [network]).filter((url) => {
        const query = decodeURIComponent(url);
        return !query.includes("udisc") && !query.includes("facebook instagram youtube tiktok");
      });
      await collectSearchHtml(networkUrls);
      await checkNetworkLinks(network, searchHtmlParts.join("\n"));
    }

    for (const alias of aliasHandles(context).slice(0, 3)) {
      onProgress?.({
        source: "web",
        message: `Searching the web for ${alias}...`,
      });
      await collectSearchHtml([
        `https://www.bing.com/search?q=${encodeURIComponent(`${alias} ${context.name} facebook instagram youtube tiktok`)}`,
      ]);
      for (const network of missing) await checkNetworkLinks(network, searchHtmlParts.join("\n"));
    }

    for (const network of missing) {
      if (found.some((item) => item.network === network)) continue;
      onProgress?.({
        source: network,
        message: `Checking more ${networkLabel(network)} handles...`,
      });
      for (const handle of sharedHandles) {
        const url = profileUrl(network, handle);
        if (!url) continue;
        const candidate = await vetCandidate(network, url, context, sharedHandles);
        if (candidate) {
          remember(candidate);
          break;
        }
      }
    }
  }

  const confirmedHandles = new Set(found.map((item) => handleFromUrl(item.url).toLowerCase()).filter(Boolean));
  for (const item of found) {
    for (const link of extractLinks(item.html)) {
      const network = networkFromUrl(link);
      if (network !== "facebook" && network !== "instagram" && network !== "youtube" && network !== "tiktok") {
        continue;
      }
      if (!searchNetworks.includes(network) || found.some((entry) => entry.network === network)) {
        continue;
      }
      const clean = cleanProfileUrl(network, link);
      if (!clean || found.some((entry) => normalizeSocialUrl(entry.url) === normalizeSocialUrl(clean))) continue;
      onProgress?.({
        source: network,
        message: `Checking linked ${networkLabel(network)} account...`,
      });
      const candidate = await vetCandidate(network, clean, context, confirmedHandles);
      if (candidate) remember(candidate);
    }
  }

  const best = searchNetworks.map((network) => {
    const matches = found.filter((item) => item.network === network);
    matches.sort((a, b) => candidateScore(b, context, confirmedHandles) - candidateScore(a, context, confirmedHandles));
    return matches[0];
  }).filter(Boolean) as Array<SocialCandidate & { html: string }>;

  const extras = found.filter(
    (item) => item.network === "tiktok" && !best.some((entry) => entry.network === item.network),
  );

  const candidates = [...best, ...extras].map(({ html: _html, ...candidate }) => candidate);
  if (input.needEmail !== false && !contactEmail) {
    onProgress?.({
      source: "email",
      message: "Searching for a public email...",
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
