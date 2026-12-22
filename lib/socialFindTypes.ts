export type SocialFindNetwork = "instagram" | "youtube" | "tiktok" | "facebook";

export type SocialFindStatus = "already-loaded" | "loaded" | "matched" | "unmatched" | "skipped";

export type SocialFindAccount = {
  id: string;
  network: SocialFindNetwork;
  url: string;
  handle: string;
  displayName: string;
  followers: number;
  photoUrl: string;
  bio: string;
  pdgaNumber: string;
  playerName: string;
  playerSlug: string;
  status: SocialFindStatus;
  note: string;
};

export type SocialFindCatalog = {
  running: boolean;
  message: string;
  updatedAt: string;
  accounts: SocialFindAccount[];
};

export const SOCIAL_FIND_NETWORKS: SocialFindNetwork[] = ["youtube", "instagram", "tiktok", "facebook"];
