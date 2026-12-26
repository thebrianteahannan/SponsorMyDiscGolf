import { attachPlayerSocial } from "@/lib/playerBacklog";
import { matchAndLoadAccount } from "@/lib/socialFindMatch";
import { accountId, isBrandAccount, personNameFrom } from "@/lib/socialFindParse";
import {
  createWebSearch,
  readSocialProfile,
  searchYoutube,
  socialLink,
  type SocialLink,
  type SocialProfile,
  type WebResult,
  type YoutubeHit,
} from "@/lib/socialFindSources";
import { readSocialFindCatalog, writeSocialFindCatalog } from "@/lib/socialFindStore";
import type { SocialFindAccount, SocialFindProgress } from "@/lib/socialFindTypes";
import { loadPlayers, loadSavedPlayers, playerRef, type PlayerRef, type PlayerRow } from "@/lib/socialFindPlayers";
import { US_STATES } from "@/lib/usStates";

const POPULAR_FOLLOWERS = 1000;
const RUN_LIMIT_MS = 25 * 60 * 1000;

const CREATOR_QUERIES = [
  "disc golf content creator",
  "amateur disc golf",
  "funny disc golf",
  "disc golf vlog",
  "disc golf tips",
  "women disc golf",
  "disc golf lifestyle",
  "disc golf putting",
  "disc golf comedy",
  "disc golf challenges",
  "disc golf family",
  "disc golf reviews",
  "disc golf beginner",
  "disc golf freestyle",
  "disc golf doubles",
  "disc golf couple",
];

const YOUTUBE_QUERIES = [
  "disc golf",
  "professional disc golf",
  "fpo disc golf",
  "mpo disc golf",
  "disc golf vlog",
  "disc golf pro",
  "pdga disc golf",
  ...CREATOR_QUERIES,
  ...US_STATES.map((state) => `${state.name} disc golf`),
];

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function containsName(text: string, name: string) {
  const needle = normalize(name);
  return Boolean(needle) && ` ${normalize(text)} `.includes(` ${needle} `);
}

function discGolf(text: string) {
  return /disc[\s_.-]*golf|\bpdga\b|\bfpo\b|\bmpo\b|\bdgpt\b|\bfrolf\b/i.test(text);
}

function organization(name: string) {
  const compact = normalize(name).replace(/\s/g, "");
  return (
    isBrandAccount(name) ||
    /^(dynamicdiscs|discgolfprotour|ultiworlddiscgolf|nadgt|innovadiscs|discraft)/.test(compact) ||
    /\b(club|tour|tournaments?|association|championships?|courses?|store|shop|academy|league|news)\b/i.test(name)
  );
}

function rotate<T>(items: T[], start: number, count: number) {
  return Array.from({ length: Math.min(count, items.length) }, (_, index) => items[(start + index) % items.length]);
}

async function parallel<T>(items: T[], concurrency: number, fn: (item: T, index: number) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        try {
          await fn(items[index], index);
        } catch (error) {
          console.error("Social discovery item failed:", error instanceof Error ? error.message : error);
        }
      }
    }),
  );
}

function searchName(result: WebResult) {
  return result.title
    .replace(/\s*\(@[^)]*\).*$/, "")
    .replace(/\s+[-|•·]\s+(?:Instagram|Facebook|TikTok|YouTube).*$/i, "")
    .replace(/\s+on Instagram.*$/i, "")
    .trim();
}

export async function runSocialFind() {
  const started = Date.now();
  const catalog = await readSocialFindCatalog();
  const accounts = new Map<string, SocialFindAccount>(catalog.accounts.map((account) => [account.id, account]));
  const initialIds = new Set(accounts.keys());
  const progress: SocialFindProgress = { run: 0, mpo: 0, fpo: 0, amateur: 0, ...catalog.progress };
  const aliases = new Map<string, string>();
  const checked = new Set<string>();
  const updated = new Set<string>();
  const search = createWebSearch();
  let lastSave = 0;
  let saveQueue = Promise.resolve();
  let matchQueue = Promise.resolve();

  const expired = () => Date.now() - started > RUN_LIMIT_MS;
  const sorted = () => [...accounts.values()].sort((a, b) => b.followers - a.followers);
  const find = (id: string) => accounts.get(aliases.get(id) ?? id);

  function save(message: string, running = true, force = false) {
    if (!force && Date.now() - lastSave < 2000) return saveQueue;
    lastSave = Date.now();
    const snapshot = {
      running,
      message,
      updatedAt: new Date().toISOString(),
      accounts: sorted(),
      progress: { ...progress },
    };
    saveQueue = saveQueue.catch(() => undefined).then(() => writeSocialFindCatalog(snapshot));
    return saveQueue;
  }

  function serial<T>(fn: () => Promise<T>): Promise<T> {
    const result = matchQueue.then(fn, fn);
    matchQueue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  function blank(link: SocialLink, displayName: string, followers = 0): SocialFindAccount {
    return {
      id: accountId(link.network, link.handle),
      network: link.network,
      url: link.url,
      handle: link.handle,
      displayName,
      followers,
      photoUrl: "",
      bio: "",
      pdgaNumber: "",
      playerName: "",
      playerSlug: "",
      status: "unmatched",
      note: "Open the social to see who this is.",
    };
  }

  function matched(account: SocialFindAccount, player: PlayerRef): SocialFindAccount {
    return {
      ...account,
      pdgaNumber: player.pdgaNumber,
      playerName: player.name,
      playerSlug: player.slug,
      status: "already-loaded",
      note: "Already in the backlog.",
    };
  }

  async function refresh(account: SocialFindAccount, profile: SocialProfile | null) {
    const current = find(account.id) ?? account;
    if (!profile) return current;
    const followers = profile.followers > 0 ? profile.followers : current.followers;
    const next: SocialFindAccount = {
      ...current,
      followers,
      photoUrl: profile.photoUrl || current.photoUrl,
      bio: profile.bio || current.bio,
    };
    accounts.set(current.id, next);
    if (profile.canonical) aliases.set(accountId(profile.canonical.network, profile.canonical.handle), current.id);
    if (followers !== current.followers) {
      updated.add(current.id);
      if (current.pdgaNumber) {
        await serial(() => attachPlayerSocial(current.pdgaNumber, current.network, current.url, followers));
      }
    }
    return next;
  }

  async function follow(source: SocialFindAccount, profile: SocialProfile | null) {
    if (!profile) return;
    for (const link of profile.links) {
      if (expired()) break;
      const id = accountId(link.network, link.handle);
      if (find(id) || checked.has(id)) continue;
      await discover(link, { source });
    }
  }

  async function discover(
    link: SocialLink,
    options: {
      player?: PlayerRef;
      source?: SocialFindAccount;
      result?: WebResult;
      youtube?: YoutubeHit;
      guessed?: boolean;
      saved?: boolean;
    } = {},
  ): Promise<SocialFindAccount | null> {
    const id = accountId(link.network, link.handle);
    const existing = find(id);
    if (existing) return existing;
    if (checked.has(id)) return null;
    checked.add(id);

    const profile = await readSocialProfile(link.network, link.url, true);
    if (!profile) return null;
    const canonical = profile.canonical;
    if (canonical) {
      const canonicalId = accountId(canonical.network, canonical.handle);
      const duplicate = find(canonicalId);
      if (duplicate) {
        aliases.set(id, duplicate.id);
        return duplicate;
      }
      if (canonicalId !== id) {
        if (checked.has(canonicalId)) return null;
        checked.add(canonicalId);
      }
    }

    const chosen = canonical ?? link;
    const result = options.result;
    const source = options.source;
    let displayName = profile.displayName || (result ? searchName(result) : "") || options.youtube?.title || "";
    const bio = profile.bio;
    const evidence = `${displayName} ${chosen.handle} ${bio} ${result?.title ?? ""} ${result?.snippet ?? ""}`;
    const followers = profile.followers || options.youtube?.followers || 0;

    if (organization(displayName) || organization(chosen.handle.replace(/[._-]/g, " "))) return null;

    let player = options.player;
    if (player && !options.saved) {
      const identity = profile.displayName || result?.title || "";
      if (!containsName(identity, player.name)) return null;
      if (options.guessed) {
        if (!containsName(profile.displayName, player.name)) return null;
        if (!discGolf(`${profile.displayName} ${chosen.handle} ${bio}`)) return null;
      } else if (!discGolf(`${displayName} ${chosen.handle} ${bio}`)) {
        const genericBio = !bio || /is on Facebook\. Join Facebook|See Instagram photos and videos/i.test(bio);
        const competitive = /champion|pro tour|world games|professional athlete|professional sports player/i.test(bio);
        if (!discGolf(evidence) || (!genericBio && !competitive)) return null;
      }
    }

    if (source?.pdgaNumber) {
      const sourceNames = [source.playerName, source.displayName, personNameFrom(source.displayName)].filter(Boolean);
      const sameName = sourceNames.some(
        (name) => containsName(displayName, name) || (displayName && containsName(name, displayName)),
      );
      const compact = (value: string) => normalize(value).replace(/\s/g, "").replace(/discgolf|dg$|official/g, "");
      const sourceHandle = compact(source.handle);
      const targetHandle = compact(chosen.handle);
      const sameHandle =
        sourceHandle.length >= 4 &&
        targetHandle.length >= 4 &&
        (sourceHandle.includes(targetHandle) || targetHandle.includes(sourceHandle));
      if (sameName || sameHandle || !displayName) {
        player = { pdgaNumber: source.pdgaNumber, name: source.playerName, slug: source.playerSlug, pro: true };
      }
    }

    if (!player && !source) {
      const ownEvidence =
        options.youtube && discGolf(`${options.youtube.title} ${options.youtube.description}`);
      if (result && !discGolf(`${displayName} ${chosen.handle} ${bio}`)) return null;
      if (!discGolf(evidence) && !ownEvidence) return null;
    }

    if (options.saved && followers < POPULAR_FOLLOWERS) return null;
    if (!player?.pro && followers < POPULAR_FOLLOWERS) {
      // Keep explicitly linked accounts when the network hides their follower count.
      if (!(source && followers === 0)) return null;
    }

    if (!displayName) displayName = player?.name || source?.displayName || chosen.handle;
    let account = blank(chosen, displayName, followers);
    account.bio = bio;
    account.photoUrl = profile.photoUrl;

    if (player) {
      account = matched(account, player);
      const selected = player;
      await serial(() => attachPlayerSocial(selected.pdgaNumber, account.network, account.url, account.followers));
    } else {
      account = await serial(() => matchAndLoadAccount(account));
      if (!account.pdgaNumber && source && !source.pdgaNumber) {
        const compact = (value: string) => normalize(value).replace(/\s/g, "").replace(/discgolf|dg$|official/g, "");
        const a = compact(source.handle);
        const b = compact(chosen.handle);
        if (
          containsName(displayName, source.displayName) ||
          (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a)))
        ) {
          account = { ...account, displayName: source.displayName };
        }
      }
    }

    const duplicate = find(account.id);
    if (duplicate) return duplicate;
    accounts.set(account.id, account);
    aliases.set(id, account.id);
    await save(`Saved ${accounts.size} social accounts so far.`);

    if (account.network === "youtube") await follow(account, profile);
    return account;
  }

  await save("Updating saved social accounts…", true, true);

  const savedPlayers = await loadSavedPlayers();
  const savedUnknown: Array<{ link: SocialLink; player: PlayerRef }> = [];
  const savedPopular: Array<{ link: SocialLink; player: PlayerRef }> = [];
  for (const row of savedPlayers) {
    if (!row.name) continue;
    for (const network of ["instagram", "facebook", "youtube", "tiktok"] as const) {
      const raw = row.socials?.[network]?.trim();
      const link = raw ? socialLink(raw) : null;
      if (!link) continue;
      const id = accountId(link.network, link.handle);
      if (find(id)) continue;
      const followers = Number(row.socialFollowers?.[network]) || 0;
      if (followers >= POPULAR_FOLLOWERS) {
        savedPopular.push({ link, player: playerRef(row) });
      } else if (followers === 0 && (network === "instagram" || network === "facebook")) {
        savedUnknown.push({ link, player: playerRef(row) });
      }
    }
  }
  await save(`Updating ${accounts.size} saved social accounts…`, true, true);

  const saved = [...accounts.values()];
  let refreshed = 0;
  await parallel(saved, 5, async (account) => {
    if (expired()) return;
    checked.add(account.id);
    const profile = await readSocialProfile(account.network, account.url, account.network === "youtube");
    const current = await refresh(account, profile);
    await follow(current, profile);
    refreshed++;
    await save(`Updating saved social accounts ${refreshed} of ${saved.length}…`);
  });

  await parallel(savedPopular, 5, async ({ link, player }) => {
    if (!expired()) await discover(link, { player });
  });

  const unknownBatch = rotate(savedUnknown, progress.run * 20, 20);
  await parallel(unknownBatch, 3, async ({ link, player }) => {
    if (!expired()) await discover(link, { player, saved: true });
  });

  const creatorQueries = rotate(CREATOR_QUERIES, progress.run * 4, 6);
  const broad = creatorQueries.flatMap((query) =>
    (["instagram", "facebook"] as const).map((network) => ({ query, network })),
  );
  await parallel(broad, 3, async ({ query, network }) => {
    if (expired()) return;
    await save(`Searching ${network === "instagram" ? "Instagram" : "Facebook"} for ${query}…`);
    const results = await search(`site:${network}.com "${query}"`);
    const fallback = results.length ? results : await search(`${query} ${network}`);
    for (const result of fallback) {
      if (expired()) break;
      if (result.network !== "instagram" && result.network !== "facebook") continue;
      await discover(result, { result });
    }
  });

  const categories = [
    { key: "mpo" as const, divisions: ["MPO"], limit: 60 },
    { key: "fpo" as const, divisions: ["FPO"], limit: 30 },
    { key: "amateur" as const, divisions: ["MA1", "MA2", "MA3", "FA1", "FA2", "FA3"], limit: 30 },
  ];
  const batches = await Promise.all(
    categories.map(async (category) => {
      const loaded = await loadPlayers(category.divisions, progress[category.key], category.limit);
      progress[category.key] = loaded.offset;
      return { ...category, rows: loaded.rows, offset: loaded.offset, completed: new Set<number>() };
    }),
  );

  const tasks: Array<{ row: PlayerRow; batch: (typeof batches)[number]; index: number }> = [];
  for (let index = 0; index < 60; index++) {
    for (const batch of batches) {
      const row = batch.rows[index];
      if (row) tasks.push({ row, batch, index });
    }
  }

  let searchedPlayers = 0;
  await parallel(tasks, 4, async ({ row, batch, index }) => {
    if (Date.now() - started > 16 * 60 * 1000) return;
    try {
      if (!row.name || normalize(row.name).split(" ").length < 2) return;
      const player = playerRef(row);
      const has = (network: string) =>
        [...accounts.values()].some((account) => account.pdgaNumber === player.pdgaNumber && account.network === network);

      if (!has("instagram") || !has("facebook")) {
        const results = await search(`"${player.name}" disc golf instagram facebook`);
        const process = async (items: WebResult[]) => {
          for (const result of items) {
            if (result.network !== "instagram" && result.network !== "facebook") continue;
            if (has(result.network)) continue;
            if (!containsName(result.title, player.name)) continue;
            await discover(result, { player, result });
          }
        };
        await process(results);

        for (const network of ["instagram", "facebook"] as const) {
          if (expired() || has(network)) continue;
          await process(await search(`site:${network}.com "${player.name}" disc golf`));
        }
      }
    } finally {
      batch.completed.add(index);
      let cursor = 0;
      while (batch.completed.has(cursor)) cursor++;
      progress[batch.key] = batch.offset + cursor;
      searchedPlayers++;
      await save(`Searching Instagram and Facebook for players ${searchedPlayers} of ${tasks.length}…`);
    }
  });
  await save(`Saved ${accounts.size} social accounts so far.`, true, true);

  const youtubeQueries = rotate(YOUTUBE_QUERIES, progress.run * 12, 16);
  const youtube = new Map<string, YoutubeHit>();
  await parallel(youtubeQueries, 3, async (query, index) => {
    if (expired()) return;
    await save(`Searching YouTube for ${query}…`);
    const hits = await searchYoutube(query, index % 3 === 2);
    for (const hit of hits) {
      const id = accountId("youtube", hit.handle);
      if (find(id) || checked.has(id)) continue;
      if (hit.followers > 0 && hit.followers < POPULAR_FOLLOWERS) continue;
      if (organization(hit.title)) continue;
      if (!youtube.has(id)) youtube.set(id, hit);
    }
  });

  const channels = [...youtube.values()].sort((a, b) => b.followers - a.followers);
  let youtubeChecked = 0;
  await parallel(channels, 5, async (channel) => {
    if (expired()) return;
    const link = socialLink(channel.url);
    if (link) await discover(link, { youtube: channel });
    youtubeChecked++;
    await save(`Checking YouTube creators ${youtubeChecked} of ${channels.length}…`);
  });

  progress.run++;
  const ranked = sorted();
  const added = ranked.filter((account) => !initialIds.has(account.id)).length;
  await save(
    `Saved ${ranked.length} disc golf social accounts. Added ${added}; updated follower counts for ${updated.size}.`,
    false,
    true,
  );
  return ranked;
}
