import { EMPTY_FOLLOWERS, EMPTY_SOCIALS, type PlayerProfile, type Tournament } from "@/lib/types";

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
    upcomingTournaments: [emptyTournament()],
    pastTournaments: [],
    accomplishments: [],
    videoUrls: [],
    socials: { ...EMPTY_SOCIALS },
    socialFollowers: { ...EMPTY_FOLLOWERS },
    sponsorshipInterests: [],
    contactEmail: "",
    featured: false,
    isUserProfile: true,
  };
}
