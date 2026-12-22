import {
  EMPTY_FOLLOWERS,
  EMPTY_PAYMENT_METHODS,
  EMPTY_SOCIALS,
  SPONSORSHIP_INTERESTS,
  type PlayerProfile,
  type Tournament,
} from "@/lib/types";

export function isFemaleDivision(division: string) {
  return division.trim().toUpperCase().startsWith("F");
}

export function sponsorshipInterestsFor(division: string) {
  return SPONSORSHIP_INTERESTS.filter((interest) => interest !== "skirts" || isFemaleDivision(division));
}

export function normalizeSponsorshipInterests(interests: readonly string[] | undefined, division: string) {
  const allowed = sponsorshipInterestsFor(division);
  return (interests ?? []).filter((interest): interest is (typeof allowed)[number] =>
    allowed.includes(interest as (typeof allowed)[number]),
  );
}

export function openSponsorshipInterests(interests: readonly string[] | undefined, division: string) {
  const sponsored = new Set(normalizeSponsorshipInterests(interests, division));
  return sponsorshipInterestsFor(division).filter((interest) => !sponsored.has(interest));
}

export const emptyTournament = (): Tournament => ({ name: "", date: "", location: "" });

export function blankProfile(): PlayerProfile {
  return {
    id: "user-profile",
    slug: "",
    name: "",
    photoUrl: "",
    hometown: "",
    bio: "",
    pdgaNumber: "",
    rating: 850,
    highestRating: 850,
    ratingHistory: [],
    division: "MA1",
    tournamentsPlayedThisYear: 0,
    upcomingTournaments: [],
    pastTournaments: [],
    accomplishments: [],
    socials: { ...EMPTY_SOCIALS },
    socialFollowers: { ...EMPTY_FOLLOWERS },
    sponsorshipInterests: [],
    sponsorshipOther: "",
    paymentMethods: { ...EMPTY_PAYMENT_METHODS },
    contactEmail: "",
    featured: false,
    isUserProfile: true,
  };
}
