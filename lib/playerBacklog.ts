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
import { supabaseRest } from "@/lib/supabaseRest";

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
  paymentMethods?: PlayerProfile["paymentMethods"];
  featured?: boolean;
  userId?: string;
};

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
  const data = await supabaseRest<PlayerRow[]>("/rest/v1/players?select=*&limit=2000");
  return (data ?? [])
    .map(rowToBacklog)
    .filter((player) => player.name && (player.complete || player.rating));
}

export async function listPublicPlayers() {
  return (await listBacklogPlayers()).filter((player) => player.hasProfile);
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
    contactEmail: incoming.contactEmail ?? current?.contactEmail,
    photoUrl: incoming.photoUrl ?? current?.photoUrl,
    bio: incoming.bio ?? current?.bio,
    rating: incoming.rating ?? current?.rating ?? 0,
    highestRating: incoming.highestRating ?? current?.highestRating,
    ratingHistory: incoming.ratingHistory ?? current?.ratingHistory,
    division: incoming.division || current?.division || "",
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
    sponsorshipInterests: current?.sponsorshipInterests,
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
  await saveBacklogPlayer(number, profile, Boolean(profile.ratingHistory?.length || profile.pastTournaments?.length));
  const current = await getBacklogPlayer(number);
  if (!current) return null;
  const saved: BacklogPlayer = {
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
    paymentMethods: profile.paymentMethods ?? current.paymentMethods,
    featured: profile.featured,
    hasProfile: true,
    userId: userId || current.userId,
    updatedAt: new Date().toISOString(),
  };
  await writePlayer(saved, saved.userId);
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
  return player?.hasProfile ? player.contactEmail ?? null : null;
}
