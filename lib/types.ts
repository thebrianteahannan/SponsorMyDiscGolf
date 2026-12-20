export const DIVISIONS = [
  "MPO",
  "FPO",
  "MA1",
  "MA2",
  "MA3",
  "FA1",
  "FA2",
  "MJ18",
  "FJ18",
] as const;

export const SPONSORSHIP_INTERESTS = [
  "discs",
  "apparel",
  "travel",
  "cash",
  "other",
] as const;

export type Division = (typeof DIVISIONS)[number];
export type SponsorshipInterest = (typeof SPONSORSHIP_INTERESTS)[number];

export type Tournament = {
  name: string;
  date: string;
  location: string;
};

export type PastTournament = Tournament & {
  place?: string;
  tier?: string;
};

export type SocialLinks = {
  instagram: string;
  youtube: string;
  tiktok: string;
  facebook: string;
  website: string;
};

export type PlayerProfile = {
  id: string;
  slug: string;
  name: string;
  photoUrl: string;
  hometown: string;
  bio: string;
  pdgaNumber: string;
  rating: number;
  division: Division;
  tournamentsPlayedThisYear: number;
  upcomingTournaments: Tournament[];
  pastTournaments?: PastTournament[];
  accomplishments: string[];
  videoUrls: string[];
  socials: SocialLinks;
  sponsorshipInterests: SponsorshipInterest[];
  contactEmail: string;
  featured: boolean;
  isUserProfile?: boolean;
};

export type ContactInquiry = {
  id: string;
  playerId: string;
  playerSlug: string;
  playerName: string;
  name: string;
  email: string;
  organization: string;
  offerType: SponsorshipInterest | "general";
  message: string;
  createdAt: string;
};

export type UserAccount = {
  id: string;
  email: string;
  passwordHash: string;
  profile: PlayerProfile;
};

export type PlayerFilters = {
  query: string;
  division: string;
  location: string;
  minRating: string;
  minTournaments: string;
};

export const EMPTY_SOCIALS: SocialLinks = {
  instagram: "",
  youtube: "",
  tiktok: "",
  facebook: "",
  website: "",
};

export const EMPTY_FILTERS: PlayerFilters = {
  query: "",
  division: "",
  location: "",
  minRating: "",
  minTournaments: "",
};
