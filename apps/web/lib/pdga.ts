import { enqueueScraperJob, getScraperJob, runScraperJob } from "@/lib/scraperJobs";

export type PdgaJob = {
  id: string;
  status: "queued" | "running" | "done" | "error";
  message: string;
  result?: {
    pdgaNumber: string;
    name: string;
    hometown: string;
    rating: number;
    highestRating?: number;
    ratingHistory?: Array<{ date: string; rating: number; roundsUsed?: number }>;
    careerStats?: import("@/lib/types").CareerStats;
    division: string;
    classification?: string;
    membershipStatus?: string;
    country?: string;
    seasonPoints?: {
      year: number;
      amateurTotal: number;
      proTotal: number;
      byDivision: Array<{ division: string; class: "pro" | "amateur" | ""; events: number; points: number }>;
    };
    previousSeasonPoints?: {
      year: number;
      amateurTotal: number;
      proTotal: number;
      byDivision: Array<{ division: string; class: "pro" | "amateur" | ""; events: number; points: number }>;
    };
    tournamentsPlayedThisYear: number;
    tournamentsPlayedPreviousYear?: number;
    upcomingTournaments: Array<{ name: string; date: string; location: string }>;
    pastTournaments: Array<{
      name: string;
      date: string;
      location: string;
      place?: string;
      tier?: string;
      points?: number;
      division?: string;
    }>;
  };
  error?: string;
};

export async function previewPdgaPlayer(pdgaNumber: string) {
  const job = await runScraperJob<{ pdgaNumber?: string; found?: boolean; name?: string }>(
    "preview",
    { pdgaNumber },
    45000,
  );
  return {
    pdgaNumber: job.result?.pdgaNumber ?? pdgaNumber,
    found: Boolean(job.result?.found),
    name: job.result?.name ?? "",
  };
}

export async function startPdgaJob(pdgaNumber: string) {
  const job = await enqueueScraperJob("pdga", { pdgaNumber });
  return {
    id: job.id,
    status: job.status,
    message: job.message || "PDGA scrape queued.",
  } satisfies PdgaJob;
}

export async function getPdgaJob(jobId: string) {
  const job = await getScraperJob<PdgaJob["result"]>(jobId);
  if (!job || job.kind !== "pdga") {
    throw new Error("That PDGA scrape job was not found.");
  }
  return {
    id: job.id,
    status: job.status,
    message: job.message,
    result: job.result ?? undefined,
    error: job.error ?? undefined,
  } satisfies PdgaJob;
}
