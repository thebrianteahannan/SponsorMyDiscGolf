import type { BacklogPlayer } from "@/lib/playerBacklog";
import { safePlayerPhoto } from "@/lib/playerPhoto";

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
  const userId = row.user_id ?? row.data.userId;
  return {
    ...row.data,
    pdgaNumber: row.pdga_number,
    slug: row.slug,
    complete: row.complete,
    hasProfile: row.has_profile,
    socialsSearched: row.socials_searched,
    userId,
    photoUrl: safePlayerPhoto({ ...row.data, userId }),
    contactEmail: row.email || row.data.contactEmail,
    updatedAt: row.updated_at,
  };
}

export function backlogToRow(player: BacklogPlayer, userId?: string | null): PlayerRow {
  const owner = userId ?? null;
  return {
    pdga_number: player.pdgaNumber,
    slug: player.slug,
    user_id: owner,
    email: player.contactEmail || null,
    has_profile: Boolean(player.hasProfile),
    complete: Boolean(player.complete),
    socials_searched: Boolean(player.socialsSearched),
    data: { ...player, photoUrl: safePlayerPhoto({ ...player, userId: owner ?? player.userId }) },
    updated_at: player.updatedAt || new Date().toISOString(),
  };
}
