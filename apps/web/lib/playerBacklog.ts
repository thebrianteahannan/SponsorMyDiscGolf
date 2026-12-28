import {
  EMPTY_FOLLOWERS,
  EMPTY_SOCIALS,
  type Division,
  type PlayerProfile,
  type SocialFollowers,
  type SocialLinks,
} from "@/lib/types";
import type { PdgaLookup } from "@/lib/importPdga";
import { backlogToRow, rowToBacklog, type PlayerRow } from "@/lib/playerMap";
import { preferredPhoto, safePlayerPhoto, type PhotoChoice } from "@/lib/playerPhoto";
import { getAuthEmailByUserId } from "@/lib/supabaseAuth";
import { supabaseRest } from "@/lib/supabaseRest";
import { stateByAbbr, stateFromHometown } from "@/lib/usStates";
import { mergeCareerStats } from "@/lib/careerStats";

export type BacklogPlayer = PdgaLookup & {
  pdgaNumber: string;
  slug: string;
  complete: boolean;
  updatedAt: string;
  hasProfile?: boolean;
  socials?: SocialLinks;
  socialFollowers?: SocialFollowers;
  socialsSearched?: boolean;
  sponsorshipInterests?: PlayerProfile["sponsorshipInterests"]; shirtSponsor?: string; sandbagSponsor?: string; retrieverSponsor?: string;
  interestedInWorlds?: boolean; region?: string;
  favoriteBrands?: string[];
  favoriteBrandsByItem?: PlayerProfile["favoriteBrandsByItem"];
  paymentMethods?: PlayerProfile["paymentMethods"];
  featured?: boolean;
  userId?: string;
  photoChoice?: PhotoChoice | null;
};

function keptContactEmail(incoming?: string, current?: string) {
  const next = incoming?.trim() ?? "";
  if (next.includes("@")) return next.toLowerCase();
  return current?.trim() || undefined;
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

async function readRow(column: "pdga_number" | "slug", value: string) {
  const rows = await supabaseRest<PlayerRow[]>(
    `/rest/v1/players?${column}=eq.${encodeURIComponent(value)}&select=*`,
  );
  return rows[0] ?? null;
}

async function writePlayer(player: BacklogPlayer, userId?: string | null) {
  const row = backlogToRow(player, userId ?? player.userId ?? null);
  await supabaseRest("/rest/v1/players?on_conflict=pdga_number", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(row),
  });
  return player;
}

export async function getBacklogPlayer(pdgaNumber: string) {
  const number = pdgaNumber.replace(/\D/g, "");
  if (!number) return null;
  const row = await readRow("pdga_number", number);
  return row ? rowToBacklog(row) : null;
}

export async function getBacklogBySlug(slug: string) {
  const row = await readRow("slug", slug);
  return row ? rowToBacklog(row) : null;
}

export async function listBacklogPlayers() {
  const rows: PlayerRow[] = [];
  for (let offset = 0; offset < 100000; offset += 1000) {
    const page = await supabaseRest<PlayerRow[]>(
      `/rest/v1/players?select=*&order=pdga_number.asc&limit=1000&offset=${offset}`,
    );
    rows.push(...(page ?? []));
    if (!page || page.length < 1000) break;
  }
  return rows.map(rowToBacklog).filter((player) => player.name);
}

type CoverageRow = {
  pdga_number: string;
  socials_searched: boolean;
  complete: boolean;
  hometown: string | null;
  name: string | null;
};

const COVERAGE_SELECT =
  "pdga_number,socials_searched,complete,hometown:data->>hometown,name:data->>name";

let coverageCache: { at: number; rows: CoverageRow[] } | null = null;

export async function listCoveragePlayers() {
  if (coverageCache && Date.now() - coverageCache.at < 15000) return coverageCache.rows;
  const rows: CoverageRow[] = [];
  for (let offset = 0; offset < 100000; offset += 10000) {
    const pages = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        supabaseRest<CoverageRow[]>(
          `/rest/v1/players?select=${COVERAGE_SELECT}&order=pdga_number.asc&limit=1000&offset=${offset + index * 1000}`,
        ),
      ),
    );
    let done = false;
    for (const page of pages) {
      rows.push(...(page ?? []));
      if (!page || page.length < 1000) done = true;
    }
    if (done) break;
  }
  const named = rows.filter((player) => player.name);
  coverageCache = { at: Date.now(), rows: named };
  return named;
}

function searchNeedle(query: string) {
  return query.trim().replace(/[%_,.()]/g, " ").replace(/\s+/g, " ").trim();
}

export async function searchBacklogPlayers(state: string, query: string): Promise<BacklogPlayer[]> {
  const needle = searchNeedle(query);
  if (!needle) return listBacklogPlayersForState(state);
  const pattern = encodeURIComponent(`*${needle}*`);
  const rows = await supabaseRest<PlayerRow[]>(
    `/rest/v1/players?select=*&or=(data->>name.ilike.${pattern},data->>hometown.ilike.${pattern},data->>bio.ilike.${pattern},pdga_number.ilike.${pattern})&limit=200`,
  );
  return (rows ?? [])
    .map(rowToBacklog)
    .filter((player) => player.name && (!state || stateFromHometown(player.hometown) === state));
}

type StateListRow = {
  pdga_number: string;
  slug: string;
  has_profile: boolean;
  socials_searched: boolean;
  name: string | null;
  hometown: string | null;
  rating: string | null; region?: string | null;
  highestRating: string | null;
  division: string | null;
  bio: string | null;
  photoUrl: string | null;
  photoChoice?: PhotoChoice | null;
  user_id?: string | null;
  tournamentsPlayedThisYear: string | null;
  upcomingTournaments: BacklogPlayer["upcomingTournaments"] | null;
  pastTournaments: BacklogPlayer["pastTournaments"] | null;
  socials: SocialLinks | null;
  socialFollowers: SocialFollowers | null;
};

const STATE_LIST_SELECT =
  "pdga_number,slug,has_profile,socials_searched,name:data->>name,hometown:data->>hometown,region:data->>region,rating:data->>rating,highestRating:data->>highestRating,division:data->>division,bio:data->>bio,photoUrl:data->>photoUrl,photoChoice:data->photoChoice,user_id,tournamentsPlayedThisYear:data->>tournamentsPlayedThisYear,upcomingTournaments:data->upcomingTournaments,pastTournaments:data->pastTournaments,socials:data->socials,socialFollowers:data->socialFollowers";

function stateListPlayer(row: StateListRow): BacklogPlayer {
  return {
    pdgaNumber: row.pdga_number,
    slug: row.slug,
    name: row.name ?? "",
    hometown: row.hometown ?? "", ...(row.region ? { region: row.region } : {}),
    rating: Number(row.rating) || 0,
    highestRating: Number(row.highestRating) || undefined,
    division: (row.division ?? "") as BacklogPlayer["division"],
    bio: row.bio ?? "",
    photoUrl: safePlayerPhoto({ photoUrl: row.photoUrl, photoChoice: row.photoChoice, userId: row.user_id, socials: row.socials }),
    photoChoice: row.photoChoice,
    tournamentsPlayedThisYear: Number(row.tournamentsPlayedThisYear) || 0,
    upcomingTournaments: row.upcomingTournaments ?? [],
    pastTournaments: row.pastTournaments ?? [],
    socials: row.socials ?? undefined,
    socialFollowers: row.socialFollowers ?? undefined,
    socialsSearched: row.socials_searched,
    hasProfile: row.has_profile,
    complete: false,
    updatedAt: "",
  };
}

export async function listStatePlayers(state: string) {
  const meta = stateByAbbr(state);
  const name = meta?.name ?? state;
  const filter =
    `or=(data->>hometown.ilike.${encodeURIComponent(`*${state}`)},` +
    `data->>hometown.ilike.${encodeURIComponent(`*${name}`)})`;
  const rows: StateListRow[] = [];
  for (let offset = 0; offset < 8000; offset += 3000) {
    const pages = await Promise.all(
      [0, 1000, 2000].map((step) =>
        supabaseRest<StateListRow[]>(
          `/rest/v1/players?select=${STATE_LIST_SELECT}&${filter}&order=pdga_number.asc&limit=1000&offset=${offset + step}`,
        ),
      ),
    );
    let done = false;
    for (const page of pages) {
      rows.push(...(page ?? []));
      if (!page || page.length < 1000) done = true;
    }
    if (done) break;
  }
  return rows
    .map(stateListPlayer)
    .filter((player) => player.name && stateFromHometown(player.hometown) === state);
}

let rankCache: { at: number; players: BacklogPlayer[] } | null = null;

export async function listAllRankPlayers() {
  if (rankCache && Date.now() - rankCache.at < 15000) return rankCache.players;
  const rows: StateListRow[] = [];
  for (let offset = 0; offset < 100000; offset += 10000) {
    const pages = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        supabaseRest<StateListRow[]>(
          `/rest/v1/players?select=${STATE_LIST_SELECT}&order=pdga_number.asc&limit=1000&offset=${offset + index * 1000}`,
        ),
      ),
    );
    let done = false;
    for (const page of pages) {
      rows.push(...(page ?? []));
      if (!page || page.length < 1000) done = true;
    }
    if (done) break;
  }
  const players = rows.map(stateListPlayer).filter((player) => player.name);
  rankCache = { at: Date.now(), players };
  return players;
}

export async function listBacklogPlayersForState(state: string, query = ""): Promise<BacklogPlayer[]> {
  if (query.trim()) return searchBacklogPlayers(state, query);
  if (state) return listStatePlayers(state);
  const needle = query.trim().toLowerCase();
  const rows = await listCoveragePlayers();
  const ids = rows
    .filter((player) => {
      if (state && stateFromHometown(player.hometown ?? "") !== state) return false;
      if (!needle) return Boolean(state);
      return `${player.name ?? ""} ${player.hometown ?? ""} ${player.pdga_number}`.toLowerCase().includes(needle);
    })
    .map((player) => player.pdga_number);
  const players: BacklogPlayer[] = [];
  for (let index = 0; index < ids.length; index += 400) {
    const groups = [0, 100, 200, 300]
      .map((offset) => ids.slice(index + offset, index + offset + 100))
      .filter((chunk) => chunk.length);
    const pages = await Promise.all(
      groups.map((chunk) =>
        supabaseRest<PlayerRow[]>(
          `/rest/v1/players?pdga_number=in.(${chunk.map(encodeURIComponent).join(",")})&select=*`,
        ),
      ),
    );
    for (const page of pages) players.push(...(page ?? []).map(rowToBacklog));
  }
  return players.filter((player) => player.name);
}

export async function writeQuickPlayers(players: BacklogPlayer[]) {
  for (let index = 0; index < players.length; index += 100) {
    const rows = players.slice(index, index + 100).map((player) => backlogToRow(player, player.userId));
    await supabaseRest("/rest/v1/players?on_conflict=pdga_number&select=pdga_number", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify(rows),
    });
  }
}

export async function saveQuickPlayer(incoming: {
  pdgaNumber: string;
  name: string;
  hometown: string;
  rating: number;
  division: string;
  tournamentsPlayedThisYear: number;
}) {
  const current = await getBacklogPlayer(incoming.pdgaNumber);
  if (current?.complete) {
    if ((current.tournamentsPlayedThisYear ?? 0) >= incoming.tournamentsPlayedThisYear) return current;
    return saveBacklogPlayer(
      incoming.pdgaNumber,
      { tournamentsPlayedThisYear: incoming.tournamentsPlayedThisYear },
      true,
    );
  }
  return saveBacklogPlayer(
    incoming.pdgaNumber,
    {
      name: current?.name || incoming.name,
      hometown: current?.hometown || incoming.hometown,
      rating: current?.rating || incoming.rating,
      division: (current?.division || incoming.division) as BacklogPlayer["division"],
      tournamentsPlayedThisYear: Math.max(current?.tournamentsPlayedThisYear ?? 0, incoming.tournamentsPlayedThisYear),
    },
    false,
  );
}

export async function listPublicPlayers() {
  const rows: PlayerRow[] = [];
  for (let offset = 0; offset < 100000; offset += 1000) {
    const page = await supabaseRest<PlayerRow[]>(
      `/rest/v1/players?has_profile=eq.true&select=*&order=pdga_number.asc&limit=1000&offset=${offset}`,
    );
    rows.push(...(page ?? []));
    if (!page || page.length < 1000) break;
  }
  return rows.map(rowToBacklog).filter((player) => player.name && player.hasProfile);
}

export async function saveBacklogPlayer(
  pdgaNumber: string,
  incoming: Partial<BacklogPlayer> & { name?: string },
  complete: boolean,
) {
  const number = pdgaNumber.replace(/\D/g, "");
  if (!number) return null;
  const current = await getBacklogPlayer(number);
  const name = incoming.name?.trim() || current?.name || "";
  const saved: BacklogPlayer = {
    pdgaNumber: number,
    slug: current?.slug || `${slugify(name) || "player"}-${number}`,
    name,
    hometown: incoming.hometown ?? current?.hometown ?? "",
    contactEmail: keptContactEmail(incoming.contactEmail, current?.contactEmail),
    photoUrl: preferredPhoto(incoming.photoUrl, current?.photoUrl),
    photoChoice: current?.photoChoice,
    bio: incoming.bio ?? current?.bio,
    rating: incoming.rating ?? current?.rating ?? 0,
    highestRating: incoming.highestRating ?? current?.highestRating,
    ratingHistory: incoming.ratingHistory ?? current?.ratingHistory, careerStats: mergeCareerStats(incoming.careerStats, current?.careerStats),
    division: incoming.division || current?.division || "",
    classification: incoming.classification ?? current?.classification,
    membershipStatus: incoming.membershipStatus ?? current?.membershipStatus,
    country: incoming.country ?? current?.country,
    seasonPoints: incoming.seasonPoints ?? current?.seasonPoints,
    previousSeasonPoints: incoming.previousSeasonPoints ?? current?.previousSeasonPoints,
    tournamentsPlayedThisYear: incoming.tournamentsPlayedThisYear ?? current?.tournamentsPlayedThisYear ?? 0,
    tournamentsPlayedPreviousYear: incoming.tournamentsPlayedPreviousYear ?? current?.tournamentsPlayedPreviousYear,
    upcomingTournaments: incoming.upcomingTournaments ?? current?.upcomingTournaments ?? [],
    pastTournaments: incoming.pastTournaments ?? current?.pastTournaments ?? [],
    accomplishments: incoming.accomplishments ?? current?.accomplishments,
    complete: complete || Boolean(current?.complete),
    hasProfile: current?.hasProfile,
    socials: current?.socials,
    socialFollowers: current?.socialFollowers,
    socialsSearched: current?.socialsSearched,
    sponsorshipInterests: current?.sponsorshipInterests, shirtSponsor: current?.shirtSponsor, sandbagSponsor: current?.sandbagSponsor, retrieverSponsor: current?.retrieverSponsor,
    interestedInWorlds: current?.interestedInWorlds, region: current?.region,
    favoriteBrands: current?.favoriteBrands,
    favoriteBrandsByItem: current?.favoriteBrandsByItem,
    paymentMethods: incoming.paymentMethods ?? current?.paymentMethods,
    featured: current?.featured,
    userId: current?.userId,
    updatedAt: new Date().toISOString(),
  };
  await writePlayer(saved, current?.userId);
  return saved;
}

export function backlogToProfile(player: BacklogPlayer): PlayerProfile {
  const division = (player.division || "MA1") as Division;
  return {
    id: player.userId || `pdga-${player.pdgaNumber}`,
    slug: player.slug,
    name: player.name,
    photoUrl: safePlayerPhoto({ ...player, userId: player.userId || player.photoChoice?.confirmedBy }),
    photoChoice: player.photoChoice ?? null,
    hometown: player.hometown, ...(player.region ? { region: player.region } : {}),
    bio: player.bio ?? "",
    pdgaNumber: player.pdgaNumber,
    rating: player.rating,
    highestRating: player.highestRating,
    ratingHistory: player.ratingHistory, ...(player.careerStats ? { careerStats: player.careerStats } : {}),
    division,
    classification: player.classification,
    membershipStatus: player.membershipStatus,
    country: player.country,
    seasonPoints: player.seasonPoints,
    previousSeasonPoints: player.previousSeasonPoints,
    tournamentsPlayedThisYear: player.tournamentsPlayedThisYear,
    upcomingTournaments: player.upcomingTournaments,
    pastTournaments: player.pastTournaments,
    accomplishments: player.accomplishments ?? [],
    socials: { ...EMPTY_SOCIALS, ...(player.socials ?? {}) },
    socialFollowers: { ...EMPTY_FOLLOWERS, ...(player.socialFollowers ?? {}) },
    sponsorshipInterests: player.sponsorshipInterests ?? [], ...(player.shirtSponsor ? { shirtSponsor: player.shirtSponsor } : {}), ...(player.sandbagSponsor ? { sandbagSponsor: player.sandbagSponsor } : {}), ...(player.retrieverSponsor ? { retrieverSponsor: player.retrieverSponsor } : {}),
    ...(player.interestedInWorlds !== undefined ? { interestedInWorlds: player.interestedInWorlds } : {}),
    ...(player.favoriteBrands ? { favoriteBrands: player.favoriteBrands } : {}),
    ...(player.favoriteBrandsByItem ? { favoriteBrandsByItem: player.favoriteBrandsByItem } : {}),
    paymentMethods: player.paymentMethods,
    contactEmail: player.hasProfile ? player.contactEmail ?? "" : "",
    featured: Boolean(player.featured),
    isUserProfile: Boolean(player.hasProfile),
    hasProfile: Boolean(player.hasProfile),
  };
}

export async function publishProfile(profile: PlayerProfile, userId?: string) {
  const number = profile.pdgaNumber.replace(/\D/g, "");
  if (!number) return null;
  const owner = await getBacklogPlayer(number);
  if (owner?.userId && userId && owner.userId !== userId) throw new Error("This PDGA number is already claimed by another account.");
  profile = { ...profile, paymentMethods: owner?.paymentMethods ?? { venmo: "", paypal: "", cashapp: "", zelle: "" } };
  const { resolvePublishedPhoto } = await import("@/lib/publishPhoto");
  const photo = await resolvePublishedPhoto(profile, owner, userId);
  await saveBacklogPlayer(number, { ...profile, photoUrl: photo.photoUrl }, Boolean(profile.ratingHistory?.length || profile.pastTournaments?.length));
  const current = await getBacklogPlayer(number);
  if (!current) return null;
  const saved: BacklogPlayer = {
    ...current,
    slug: profile.slug || current.slug,
    name: profile.name || current.name,
    hometown: profile.hometown || current.hometown, region: profile.region ?? current.region,
    bio: profile.bio || current.bio,
    photoUrl: photo.photoUrl,
    photoChoice: photo.photoChoice,
    contactEmail: keptContactEmail(profile.contactEmail, current.contactEmail),
    socials: profile.socials,
    socialFollowers: profile.socialFollowers,
    sponsorshipInterests: profile.sponsorshipInterests, shirtSponsor: typeof profile.shirtSponsor === "string" ? profile.shirtSponsor.trim().slice(0, 40) : current.shirtSponsor, sandbagSponsor: typeof profile.sandbagSponsor === "string" ? profile.sandbagSponsor.trim().slice(0, 40) : current.sandbagSponsor, retrieverSponsor: typeof profile.retrieverSponsor === "string" ? profile.retrieverSponsor.trim().slice(0, 40) : current.retrieverSponsor,
    interestedInWorlds: profile.interestedInWorlds ?? current.interestedInWorlds,
    favoriteBrands: profile.favoriteBrands ?? current.favoriteBrands,
    favoriteBrandsByItem: profile.favoriteBrandsByItem ?? current.favoriteBrandsByItem,
    paymentMethods: profile.paymentMethods ?? current.paymentMethods,
    featured: profile.featured,
    hasProfile: profile.hasProfile !== false,
    userId: userId || current.userId,
    updatedAt: new Date().toISOString(),
  };
  await writePlayer(saved, saved.userId);
  return saved;
}

export async function attachPlayerSocial(
  pdgaNumber: string,
  network: keyof SocialLinks,
  url: string,
  followers: number,
) {
  const current = await getBacklogPlayer(pdgaNumber);
  if (!current || network === "website" || !url.trim()) return current;
  const socials = { ...EMPTY_SOCIALS, ...(current.socials ?? {}) };
  const socialFollowers = { ...EMPTY_FOLLOWERS, ...(current.socialFollowers ?? {}) };
  const previousUrl = socials[network]?.trim();
  const normalize = (value: string) => value.trim().replace(/\/+$/, "").toLowerCase();
  if (!previousUrl) socials[network] = url.trim();
  if (!previousUrl || normalize(previousUrl) === normalize(url)) {
    socialFollowers[network] = followers > 0 ? followers : socialFollowers[network] ?? 0;
  } else {
    socialFollowers[network] = Math.max(socialFollowers[network] ?? 0, followers || 0);
  }
  const saved: BacklogPlayer = {
    ...current,
    socials,
    socialFollowers,
    updatedAt: new Date().toISOString(),
  };
  await writePlayer(saved, current.userId);
  return saved;
}

export async function savePlayerSocials(
  pdgaNumber: string,
  socials: SocialLinks,
  socialFollowers?: SocialFollowers,
) {
  const current = await getBacklogPlayer(pdgaNumber);
  if (!current) return null;
  const saved: BacklogPlayer = {
    ...current,
    socials: { ...EMPTY_SOCIALS, ...socials },
    socialFollowers: { ...EMPTY_FOLLOWERS, ...(socialFollowers ?? current.socialFollowers ?? {}) },
    socialsSearched: true,
    updatedAt: new Date().toISOString(),
  };
  await writePlayer(saved, current.userId);
  return saved;
}

export async function findProfileEmailByPdga(pdgaNumber: string) {
  const player = await getBacklogPlayer(pdgaNumber);
  if (!player || (!player.hasProfile && !player.userId)) return null;
  if (player.userId) return getAuthEmailByUserId(player.userId);
  return player.contactEmail?.includes("@") ? player.contactEmail : null;
}
