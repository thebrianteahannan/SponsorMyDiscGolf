import { isPdgaPhoto } from "@/lib/playerPhoto";
import type {
  Division,
  PastTournament,
  PlayerProfile,
  RatingHistoryEntry,
  SeasonPoints,
  SocialFollowers,
  SocialLinks,
  Tournament,
} from "@/lib/types";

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
  careerStats?: PlayerProfile["careerStats"];
  division: Division | "";
  classification?: string;
  membershipStatus?: string;
  country?: string;
  seasonPoints?: SeasonPoints;
  previousSeasonPoints?: SeasonPoints;
  tournamentsPlayedThisYear: number;
  tournamentsPlayedPreviousYear?: number;
  upcomingTournaments: Tournament[];
  pastTournaments: PastTournament[];
  accomplishments?: string[];
  socials?: SocialLinks;
  socialFollowers?: SocialFollowers;
  socialsSearched?: boolean;
};

function lowerSocialUrl(url: string) {
  const trimmed = url.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    parsed.pathname = parsed.pathname.toLowerCase();
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return trimmed.toLowerCase();
  }
}

function lowerSocials(socials: SocialLinks): SocialLinks {
  return {
    facebook: lowerSocialUrl(socials.facebook ?? ""),
    instagram: lowerSocialUrl(socials.instagram ?? ""),
    youtube: lowerSocialUrl(socials.youtube ?? ""),
    tiktok: lowerSocialUrl(socials.tiktok ?? ""),
    website: socials.website ?? "",
  };
}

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
    contactEmail: current.contactEmail,
    photoUrl: isPdgaPhoto(data.photoUrl) ? data.photoUrl : overwriteFilled ? "" : current.photoUrl,
    bio: keep(current.bio, data.bio),
    rating: data.rating || current.rating,
    highestRating: data.highestRating || current.highestRating || data.rating || current.rating,
    ratingHistory: data.ratingHistory?.length ? data.ratingHistory : current.ratingHistory,
    careerStats: data.careerStats ?? current.careerStats,
    division: data.division || current.division,
    classification: data.classification || current.classification,
    membershipStatus: data.membershipStatus || current.membershipStatus,
    country: data.country || current.country,
    seasonPoints: data.seasonPoints ?? current.seasonPoints,
    previousSeasonPoints: data.previousSeasonPoints ?? current.previousSeasonPoints,
    tournamentsPlayedThisYear: data.tournamentsPlayedThisYear,
    upcomingTournaments: data.upcomingTournaments.length
      ? data.upcomingTournaments
      : current.upcomingTournaments,
    pastTournaments: data.pastTournaments,
    accomplishments:
      overwriteFilled || !current.accomplishments.length
        ? data.accomplishments ?? current.accomplishments
        : current.accomplishments,
    socials:
      overwriteFilled && data.socials
        ? lowerSocials(data.socials)
        : data.socials
          ? {
              ...current.socials,
              ...Object.fromEntries(
                Object.entries(lowerSocials(data.socials)).filter(([, url]) => Boolean(url?.trim())),
              ),
            }
          : current.socials,
    socialFollowers:
      overwriteFilled && data.socialFollowers
        ? { ...data.socialFollowers }
        : data.socialFollowers
          ? { ...(current.socialFollowers ?? data.socialFollowers), ...data.socialFollowers }
          : current.socialFollowers,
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
  const startData = (await startResponse.json()) as {
    id?: string;
    error?: string;
    status?: string;
    message?: string;
    result?: PdgaLookup;
  };
  if (startResponse.ok && startData.status === "done" && startData.result) {
    onMessage(startData.message || "Loaded saved PDGA profile.");
    return startData.result;
  }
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
      const year = String(new Date().getFullYear());
      const thisYearCount = data.pastTournaments.filter((event) => event.date.startsWith(`${year}-`)).length;
      onMessage(
        `PDGA lookup finished. Filled ${data.name || "player"}, rating ${data.rating || "n/a"}, career high ${data.highestRating || data.rating || "n/a"}, ${data.upcomingTournaments.length} upcoming, and ${thisYearCount} completed tournament${thisYearCount === 1 ? "" : "s"} played this year.`,
      );
      return data;
    }
  }

  throw new Error("The PDGA scrape is taking longer than expected. Try again in a moment.");
}

export async function findPdgaSocials(
  input: {
    name: string;
    hometown: string;
    pdgaNumber: string;
    aliases?: string[];
    needEmail?: boolean;
    networks?: Array<"facebook" | "instagram" | "youtube" | "tiktok">;
  },
  onProgress?: (progress: {
    source: string;
    message: string;
    candidate?: {
      network: "facebook" | "instagram" | "youtube" | "tiktok" | "website";
      url: string;
      followers: number;
      photoUrl: string;
      reason: string;
    };
    contactEmail?: string;
  }) => void,
) {
  const response = await fetch("/api/find-socials", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok || !response.body) {
    throw new Error("Could not search for social profiles right now.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: {
    error?: string;
    candidates?: Array<{
      network: "facebook" | "instagram" | "youtube" | "tiktok" | "website";
      url: string;
      followers: number;
      photoUrl: string;
      reason: string;
    }>;
    photoUrl?: string;
    contactEmail?: string;
  } | null = null;

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line) as {
        type?: string;
        source?: string;
        message?: string;
        error?: string;
        candidate?: {
          network: "facebook" | "instagram" | "youtube" | "tiktok" | "website";
          url: string;
          followers: number;
          photoUrl: string;
          reason: string;
        };
        candidates?: Array<{
          network: "facebook" | "instagram" | "youtube" | "tiktok" | "website";
          url: string;
          followers: number;
          photoUrl: string;
          reason: string;
        }>;
        photoUrl?: string;
        contactEmail?: string;
      };
      if (event.type === "progress" && event.message) {
        onProgress?.({
          source: event.source ?? "web",
          message: event.message,
          candidate: event.candidate,
          contactEmail: event.contactEmail,
        });
      }
      if (event.type === "error") {
        throw new Error(event.error ?? "Could not search for social profiles right now.");
      }
      if (event.type === "done") {
        result = event;
      }
    }
    if (done) break;
  }

  if (!result) {
    throw new Error("Could not search for social profiles right now.");
  }
  return result;
}
