import type { BacklogPlayer } from "@/lib/playerBacklog";

export type PlayerRow = {
  pdga_number: string;
  slug: string;
  user_id: string | null;
  email: string | null;
  has_profile: boolean;
  complete: boolean;
  socials_searched: boolean;
  data: BacklogPlayer;
  updated_at: string;
};

export function rowToBacklog(row: PlayerRow): BacklogPlayer {
  return {
    ...row.data,
    pdgaNumber: row.pdga_number,
    slug: row.slug,
    complete: row.complete,
    hasProfile: row.has_profile,
    socialsSearched: row.socials_searched,
    userId: row.user_id ?? row.data.userId,
    contactEmail: row.email || row.data.contactEmail,
    updatedAt: row.updated_at,
  };
}

export function backlogToRow(player: BacklogPlayer, userId?: string | null): PlayerRow {
  return {
    pdga_number: player.pdgaNumber,
    slug: player.slug,
    user_id: userId ?? null,
    email: player.contactEmail || null,
    has_profile: Boolean(player.hasProfile),
    complete: Boolean(player.complete),
    socials_searched: Boolean(player.socialsSearched),
    data: player,
    updated_at: player.updatedAt || new Date().toISOString(),
  };
}
