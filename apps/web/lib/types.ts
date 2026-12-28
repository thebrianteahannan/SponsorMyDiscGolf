import type { PhotoChoice } from "@/lib/playerPhoto";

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
  "discbags",
  "towels",
  "sandbags",
  "retrievers",
  "shoes",
  "shirts",
  "shorts",
  "skirts",
  "pants",
  "socks",
  "minis",
  "discs",
  "gas",
  "carmaintenance",
  "hotel",
  "registrationfees",
  "food",
] as const;

export const PAYMENT_METHODS = ["venmo", "paypal", "cashapp", "zelle"] as const;

export type Division = (typeof DIVISIONS)[number];
export type SponsorshipInterest = (typeof SPONSORSHIP_INTERESTS)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type Tournament = {
  name: string;
  date: string;
  location: string;
};

export type PastTournament = Tournament & {
  place?: string;
  tier?: string;
  points?: number;
  division?: string;
};

export type SeasonDivisionPoints = {
  division: string;
  class: "pro" | "amateur" | "";
  events: number;
  points: number;
};

export type SeasonPoints = {
  year: number;
  amateurTotal: number;
  proTotal: number;
  byDivision: SeasonDivisionPoints[];
};

export type CareerStats = {
  pdgaNumber: string;
  highestRound?: {
    rating: number;
    name: string;
    date: string;
    round: string;
    division: string;
  } | null;
  thousandRatedRounds?: number;
  bestFinishes: Array<{
    tier: string;
    place: number;
    name: string;
    date: string;
    division: string;
  }>;
  updatedAt: string;
};

export type RatingHistoryEntry = {
  date: string;
  rating: number;
  roundsUsed?: number;
};

export type SocialLinks = {
  facebook: string;
  instagram: string;
  youtube: string;
  tiktok: string;
  website: string;
};

export type SocialFollowers = {
  instagram: number;
  youtube: number;
  tiktok: number;
  facebook: number;
};

export type PaymentMethods = Record<PaymentMethod, string>;

export type PlayerProfile = {
  id: string;
  slug: string;
  name: string;
  photoUrl: string;
  photoChoice?: PhotoChoice | null;
  hometown: string;
  region?: string;
  bio: string;
  pdgaNumber: string;
  rating: number;
  highestRating?: number;
  ratingHistory?: RatingHistoryEntry[];
  careerStats?: CareerStats;
  division: Division;
  classification?: string;
  membershipStatus?: string;
  country?: string;
  seasonPoints?: SeasonPoints;
  previousSeasonPoints?: SeasonPoints;
  tournamentsPlayedThisYear: number;
  upcomingTournaments: Tournament[];
  pastTournaments?: PastTournament[];
  accomplishments: string[];
  socials: SocialLinks;
  socialFollowers?: SocialFollowers;
  sponsorshipInterests: SponsorshipInterest[];
  sponsorshipOther?: string;
  shirtSponsor?: string;
  sandbagSponsor?: string;
  retrieverSponsor?: string;
  interestedInWorlds?: boolean;
  favoriteBrands?: string[];
  favoriteBrandsByItem?: import("@/lib/brandItems").FavoriteBrandsByItem;
  paymentMethods?: PaymentMethods;
  verified?: boolean;
  contactEmail: string;
  featured: boolean;
  isUserProfile?: boolean;
  hasProfile?: boolean;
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
  sponsor?: boolean;
  email: string;
  passwordHash: string;
  profile: PlayerProfile;
};

export type PlayerFilters = {
  query: string;
  division: string;
  location: string;
  city: string;
  state: string;
  region?: string;
  minRating: string;
  minTournaments: string;
};

export const EMPTY_SOCIALS: SocialLinks = {
  facebook: "",
  instagram: "",
  youtube: "",
  tiktok: "",
  website: "",
};

export const EMPTY_FOLLOWERS: SocialFollowers = {
  instagram: 0,
  youtube: 0,
  tiktok: 0,
  facebook: 0,
};

export const EMPTY_PAYMENT_METHODS: PaymentMethods = {
  venmo: "",
  paypal: "",
  cashapp: "",
  zelle: "",
};

export const EMPTY_FILTERS: PlayerFilters = {
  query: "",
  division: "",
  location: "",
  city: "",
  state: "",
  minRating: "",
  minTournaments: "",
};
