import type { PlayerProfile } from "@/lib/types";

export type FeaturedPlayer = {
  profile?: PlayerProfile;
  pdgaNumber: string;
  slug: string;
  name: string;
  hometown: string;
  state: string;
  rating: number;
  division: string;
  photoUrl: string;
  hasProfile: boolean;
  reasons: string[];
};

export type FeaturedGroups = {
  pro: FeaturedPlayer[];
  amateur: FeaturedPlayer[];
};

export function featuredCategory(division: string): keyof FeaturedGroups | null {
  const value = (division || "").trim().toUpperCase();
  if (!value) return null;
  return /^(?:[MF]P|PRO$)/.test(value) ? "pro" : "amateur";
}

export type FeaturedResponse = {
  groups?: FeaturedGroups;
  week: string;
  currentWeek: string;
  weeks: string[];
  state: string;
  players: FeaturedPlayer[];
};

export type FeaturedResult = {
  pdgaNumber: string;
  name: string;
  hometown: string;
  rating: number;
  division: string;
  event: string;
  date: string;
  tier: string;
  place: string;
};

export type SocialSnapshot = Record<string, { url: string; followers: number; posts: number | null }>;
