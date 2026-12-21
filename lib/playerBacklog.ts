import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  EMPTY_FOLLOWERS,
  EMPTY_SOCIALS,
  type Division,
  type PlayerProfile,
  type SocialFollowers,
  type SocialLinks,
} from "@/lib/types";
import type { PdgaLookup } from "@/lib/importPdga";

export type BacklogPlayer = PdgaLookup & {
  pdgaNumber: string;
  slug: string;
  complete: boolean;
  updatedAt: string;
  hasProfile?: boolean;
  socials?: SocialLinks;
  socialFollowers?: SocialFollowers;
  socialsSearched?: boolean;
  sponsorshipInterests?: PlayerProfile["sponsorshipInterests"];
  featured?: boolean;
};

type BacklogFile = {
  players: Record<string, BacklogPlayer>;
};

const backlogPath = process.env.PLAYER_BACKLOG_PATH || join(process.cwd(), "data", "players.json");
let writeQueue = Promise.resolve();

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

async function readBacklog(): Promise<BacklogFile> {
  try {
    const raw = await readFile(backlogPath, "utf8");
    const data = JSON.parse(raw) as BacklogFile;
    return { players: data.players ?? {} };
  } catch {
    return { players: {} };
  }
}

async function writeBacklog(data: BacklogFile) {
  await mkdir(dirname(backlogPath), { recursive: true });
  await writeFile(backlogPath, JSON.stringify(data, null, 2));
}

function enqueueWrite(task: () => Promise<void>) {
  const next = writeQueue.then(task, task);
  writeQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export async function getBacklogPlayer(pdgaNumber: string) {
  const number = pdgaNumber.replace(/\D/g, "");
  if (!number) return null;
  const data = await readBacklog();
  return data.players[number] ?? null;
}

export async function getBacklogBySlug(slug: string) {
  const data = await readBacklog();
  return Object.values(data.players).find((player) => player.slug === slug) ?? null;
}

export async function listBacklogPlayers() {
  const data = await readBacklog();
  return Object.values(data.players).filter((player) => player.name && (player.complete || player.rating));
}

export async function listPublicPlayers() {
  return (await listBacklogPlayers()).filter((player) => player.hasProfile);
}

export async function saveBacklogPlayer(
  pdgaNumber: string,
  incoming: Partial<PdgaLookup> & { name?: string },
  complete: boolean,
) {
  const number = pdgaNumber.replace(/\D/g, "");
  if (!number) return null;

  let saved: BacklogPlayer | null = null;
  await enqueueWrite(async () => {
    const data = await readBacklog();
    const current = data.players[number];
    const name = incoming.name?.trim() || current?.name || "";
    saved = {
      pdgaNumber: number,
      slug: current?.slug || `${slugify(name) || "player"}-${number}`,
      name,
      hometown: incoming.hometown ?? current?.hometown ?? "",
      contactEmail: incoming.contactEmail ?? current?.contactEmail,
      photoUrl: incoming.photoUrl ?? current?.photoUrl,
      bio: incoming.bio ?? current?.bio,
      rating: incoming.rating ?? current?.rating ?? 0,
      highestRating: incoming.highestRating ?? current?.highestRating,
      ratingHistory: incoming.ratingHistory ?? current?.ratingHistory,
      division: incoming.division || current?.division || "",
      tournamentsPlayedThisYear: incoming.tournamentsPlayedThisYear ?? current?.tournamentsPlayedThisYear ?? 0,
      upcomingTournaments: incoming.upcomingTournaments ?? current?.upcomingTournaments ?? [],
      pastTournaments: incoming.pastTournaments ?? current?.pastTournaments ?? [],
      accomplishments: incoming.accomplishments ?? current?.accomplishments,
      complete: complete || Boolean(current?.complete),
      hasProfile: current?.hasProfile,
      socials: current?.socials,
      socialFollowers: current?.socialFollowers,
      socialsSearched: current?.socialsSearched,
      sponsorshipInterests: current?.sponsorshipInterests,
      featured: current?.featured,
      updatedAt: new Date().toISOString(),
    };
    data.players[number] = saved;
    await writeBacklog(data);
  });
  return saved;
}

export function backlogToProfile(player: BacklogPlayer): PlayerProfile {
  const division = (player.division || "MA1") as Division;
  return {
    id: `pdga-${player.pdgaNumber}`,
    slug: player.slug,
    name: player.name,
    photoUrl: player.photoUrl ?? "",
    hometown: player.hometown,
    bio: player.bio ?? "",
    pdgaNumber: player.pdgaNumber,
    rating: player.rating,
    highestRating: player.highestRating,
    ratingHistory: player.ratingHistory,
    division,
    tournamentsPlayedThisYear: player.tournamentsPlayedThisYear,
    upcomingTournaments: player.upcomingTournaments,
    pastTournaments: player.pastTournaments,
    accomplishments: player.accomplishments ?? [],
    socials: { ...EMPTY_SOCIALS, ...(player.socials ?? {}) },
    socialFollowers: { ...EMPTY_FOLLOWERS, ...(player.socialFollowers ?? {}) },
    sponsorshipInterests: player.sponsorshipInterests ?? [],
    contactEmail: player.hasProfile ? player.contactEmail ?? "" : "",
    featured: Boolean(player.featured),
    isUserProfile: Boolean(player.hasProfile),
    hasProfile: Boolean(player.hasProfile),
  };
}

export async function publishProfile(profile: PlayerProfile) {
  const number = profile.pdgaNumber.replace(/\D/g, "");
  if (!number) return null;
  await saveBacklogPlayer(number, profile, Boolean(profile.ratingHistory?.length || profile.pastTournaments?.length));
  let saved: BacklogPlayer | null = null;
  await enqueueWrite(async () => {
    const data = await readBacklog();
    const current = data.players[number];
    if (!current) return;
    saved = {
      ...current,
      slug: profile.slug || current.slug,
      name: profile.name || current.name,
      hometown: profile.hometown || current.hometown,
      bio: profile.bio || current.bio,
      photoUrl: profile.photoUrl || current.photoUrl,
      contactEmail: profile.contactEmail,
      socials: profile.socials,
      socialFollowers: profile.socialFollowers,
      sponsorshipInterests: profile.sponsorshipInterests,
      featured: profile.featured,
      hasProfile: true,
      updatedAt: new Date().toISOString(),
    };
    data.players[number] = saved;
    await writeBacklog(data);
  });
  return saved ?? (await getBacklogPlayer(number));
}

export async function savePlayerSocials(
  pdgaNumber: string,
  socials: SocialLinks,
  socialFollowers?: SocialFollowers,
) {
  const number = pdgaNumber.replace(/\D/g, "");
  if (!number) return null;
  let saved: BacklogPlayer | null = null;
  await enqueueWrite(async () => {
    const data = await readBacklog();
    const current = data.players[number];
    if (!current) return;
    saved = {
      ...current,
      socials: { ...EMPTY_SOCIALS, ...socials },
      socialFollowers: { ...EMPTY_FOLLOWERS, ...(socialFollowers ?? current.socialFollowers ?? {}) },
      socialsSearched: true,
      updatedAt: new Date().toISOString(),
    };
    data.players[number] = saved;
    await writeBacklog(data);
  });
  return saved;
}
