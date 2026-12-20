import type { Division, PastTournament, PlayerProfile, RatingHistoryEntry, Tournament } from "@/lib/types";

export type PdgaLookup = {
  error?: string;
  name: string;
  hometown: string;
  contactEmail?: string;
  photoUrl?: string;
  bio?: string;
  rating: number;
  highestRating?: number;
  ratingHistory?: RatingHistoryEntry[];
  division: Division | "";
  tournamentsPlayedThisYear: number;
  upcomingTournaments: Tournament[];
  pastTournaments: PastTournament[];
  accomplishments?: string[];
};

export function applyPdgaLookup(
  current: PlayerProfile,
  data: PdgaLookup,
  overwriteFilled: boolean,
): PlayerProfile {
  const keep = (existing: string, incoming?: string) =>
    overwriteFilled || !existing.trim() ? incoming || existing : existing;

  return {
    ...current,
    pdgaNumber: current.pdgaNumber.replace(/\D/g, "") || current.pdgaNumber,
    name: keep(current.name, data.name),
    hometown: keep(current.hometown, data.hometown),
    contactEmail: keep(current.contactEmail, data.contactEmail),
    photoUrl: keep(current.photoUrl, data.photoUrl),
    bio: keep(current.bio, data.bio),
    rating: data.rating || current.rating,
    highestRating: data.highestRating || current.highestRating || data.rating || current.rating,
    ratingHistory: data.ratingHistory?.length ? data.ratingHistory : current.ratingHistory,
    division: data.division || current.division,
    tournamentsPlayedThisYear: data.tournamentsPlayedThisYear,
    upcomingTournaments: data.upcomingTournaments.length
      ? data.upcomingTournaments
      : current.upcomingTournaments,
    pastTournaments: data.pastTournaments,
    accomplishments:
      overwriteFilled || !current.accomplishments.length
        ? data.accomplishments ?? current.accomplishments
        : current.accomplishments,
  };
}

export async function importPdgaProfile(
  pdgaNumber: string,
  onMessage: (message: string) => void,
  isCurrent: () => boolean,
) {
  onMessage("Looking up that PDGA number. We'll fill in the profile when it's done.");
  const startResponse = await fetch("/api/pdga", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pdgaNumber }),
  });
  const startData = (await startResponse.json()) as { id?: string; error?: string };
  if (!startResponse.ok || !startData.id) {
    throw new Error(startData.error ?? "Could not start the PDGA scrape.");
  }

  for (let attempt = 0; attempt < 180; attempt += 1) {
    await new Promise((resolve) => window.setTimeout(resolve, 1000));
    if (!isCurrent()) return null;

    const pollResponse = await fetch(`/api/pdga?jobId=${encodeURIComponent(startData.id)}`);
    const job = (await pollResponse.json()) as {
      status?: string;
      message?: string;
      error?: string;
      result?: PdgaLookup;
    };
    if (!pollResponse.ok) {
      throw new Error(job.error ?? "Could not check the PDGA scrape.");
    }
    if (job.message) onMessage(job.message);
    if (job.status === "error") {
      throw new Error(job.error ?? "PDGA scrape failed.");
    }
    if (job.status === "done" && job.result) {
      const data = job.result;
      onMessage(
        `PDGA lookup finished. Filled ${data.name || "player"}, rating ${data.rating || "n/a"}, career high ${data.highestRating || data.rating || "n/a"}, ${data.upcomingTournaments.length} upcoming, and ${data.pastTournaments.length} past tournaments.`,
      );
      return data;
    }
  }

  throw new Error("The PDGA scrape is taking longer than expected. Try again in a moment.");
}

export async function findPdgaSocials(input: {
  name: string;
  hometown: string;
  keywords: string;
  pdgaNumber: string;
}) {
  const response = await fetch("/api/find-socials", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await response.json()) as {
    error?: string;
    socials?: PlayerProfile["socials"];
    socialFollowers?: PlayerProfile["socialFollowers"];
    photoUrl?: string;
    found?: string[];
  };
  if (!response.ok || !data.socials) {
    throw new Error(data.error ?? "Could not search for social profiles right now.");
  }
  return data;
}

export async function findPdgaSocialAlternative(input: {
  name: string;
  hometown: string;
  keywords: string;
  pdgaNumber: string;
  network: keyof PlayerProfile["socials"];
  exclude: string[];
}) {
  const response = await fetch("/api/find-socials", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await response.json()) as {
    error?: string;
    url?: string;
    followers?: number;
    alternatives?: string[];
  };
  if (!response.ok) {
    throw new Error(data.error ?? "Could not search for other social profiles right now.");
  }
  return data;
}
