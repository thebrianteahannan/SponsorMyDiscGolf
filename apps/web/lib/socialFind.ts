import { curlText, parseFollowers, parseSocialPhoto } from "@/lib/findSocials";
import { fetchSocialProfileHtml } from "@/lib/socialLookup";
import { matchAndLoadAccount } from "@/lib/socialFindMatch";
import {
  accountId,
  isBrandAccount,
  linkedSocials,
  looksLikeDiscGolf,
  parseYoutubeChannelPage,
  parseYoutubeChannels,
  youtubeSearchUrl,
  type YoutubeChannelHit,
} from "@/lib/socialFindParse";
import { writeSocialFindCatalog } from "@/lib/socialFindStore";
import type { SocialFindAccount, SocialFindNetwork } from "@/lib/socialFindTypes";

const QUERIES = [
  "disc golf",
  "professional disc golf",
  "fpo disc golf",
  "mpo disc golf",
  "disc golf vlog",
  "disc golf pro",
  "pdga disc golf",
];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function saveProgress(message: string, accounts: SocialFindAccount[], running = true) {
  await writeSocialFindCatalog({
    running,
    message,
    updatedAt: new Date().toISOString(),
    accounts: [...accounts].sort((a, b) => b.followers - a.followers),
  });
}

function blankAccount(
  network: SocialFindNetwork,
  url: string,
  handle: string,
  displayName: string,
  followers: number,
  photoUrl: string,
  bio: string,
): SocialFindAccount {
  return {
    id: accountId(network, handle),
    network,
    url,
    handle,
    displayName,
    followers,
    photoUrl,
    bio,
    pdgaNumber: "",
    playerName: "",
    playerSlug: "",
    status: "unmatched",
    note: "",
  };
}

async function collectYoutubeChannels() {
  const found = new Map<string, YoutubeChannelHit>();
  for (const query of QUERIES) {
    try {
      const html = await curlText(youtubeSearchUrl(query));
      for (const hit of parseYoutubeChannels(html)) {
        const current = found.get(hit.handle.toLowerCase());
        if (!current || hit.followers > current.followers) found.set(hit.handle.toLowerCase(), hit);
      }
    } catch {
      // Keep going if one search page fails.
    }
    await sleep(400);
  }
  return [...found.values()].sort((a, b) => b.followers - a.followers).slice(0, 40);
}

async function readProfile(network: SocialFindNetwork, url: string) {
  const html =
    network === "youtube" ? await curlText(url).catch(() => "") : await fetchSocialProfileHtml(network, url);
  if (!html || html.length < 400) return null;
  const youtube = network === "youtube" ? parseYoutubeChannelPage(html) : null;
  const title =
    youtube?.title ||
    html.match(/property="og:title" content="([^"]+)"/)?.[1] ||
    html.match(/"nickname":"([^"]+)"/)?.[1] ||
    "";
  const bio =
    youtube?.bio ||
    html.match(/property="og:description" content="([^"]+)"/)?.[1] ||
    html.match(/"signature":"([^"]*)"/)?.[1] ||
    html.match(/"biography":"([^"]*)"/)?.[1] ||
    "";
  return {
    html,
    displayName: title.replace(/\s+[|•].*$/, "").trim(),
    bio,
    photoUrl: youtube?.photoUrl || parseSocialPhoto(html),
    followers: parseFollowers(network, html),
  };
}

export async function runSocialFind() {
  const accounts = new Map<string, SocialFindAccount>();
  await saveProgress("Searching YouTube for disc golf channels…", [...accounts.values()]);

  const channels = await collectYoutubeChannels();
  await saveProgress(`Found ${channels.length} YouTube channels. Opening the most followed…`, [...accounts.values()]);

  for (const [index, channel] of channels.entries()) {
    await saveProgress(`Checking YouTube ${index + 1} of ${channels.length}: ${channel.title}`, [...accounts.values()]);
    const profile = await readProfile("youtube", channel.url);
    const displayName = profile?.displayName || channel.title;
    const bio = profile?.bio ?? "";
    const hay = `${displayName} ${bio} ${channel.handle}`;
    if (!looksLikeDiscGolf(hay) && !looksLikeDiscGolf(channel.title)) continue;
    if (isBrandAccount(displayName, bio)) continue;

    const youtubeAccount = blankAccount(
      "youtube",
      channel.url,
      channel.handle,
      displayName,
      profile?.followers || channel.followers,
      profile?.photoUrl ?? "",
      bio,
    );
    accounts.set(youtubeAccount.id, await matchAndLoadAccount(youtubeAccount));

    const extras = linkedSocials(profile?.html ?? "");
    for (const extra of extras) {
      if (accounts.has(accountId(extra.network, extra.handle))) continue;
      await saveProgress(`Checking ${extra.network} @${extra.handle} from ${displayName}`, [...accounts.values()]);
      const extraProfile = await readProfile(extra.network, extra.url);
      if (!extraProfile) continue;
      const extraAccount = blankAccount(
        extra.network,
        extra.url,
        extra.handle,
        extraProfile?.displayName || displayName,
        extraProfile?.followers ?? 0,
        extraProfile?.photoUrl ?? "",
        extraProfile?.bio || bio,
      );
      accounts.set(extraAccount.id, await matchAndLoadAccount(extraAccount));
      await sleep(250);
    }
    await saveProgress(`Saved ${accounts.size} social accounts so far.`, [...accounts.values()]);
    await sleep(250);
  }

  const ranked = [...accounts.values()].sort((a, b) => b.followers - a.followers);
  await saveProgress(`Found ${ranked.length} disc golf social accounts.`, ranked, false);
  return ranked;
}
