const SCRAPER_URL = process.env.PDGA_SCRAPER_URL || "http://127.0.0.1:4310";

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
    division: string;
    tournamentsPlayedThisYear: number;
    upcomingTournaments: Array<{ name: string; date: string; location: string }>;
    pastTournaments: Array<{
      name: string;
      date: string;
      location: string;
      place?: string;
      tier?: string;
    }>;
  };
  error?: string;
};

async function scraperFetch(path: string, init?: RequestInit) {
  try {
    return await fetch(`${SCRAPER_URL}${path}`, init);
  } catch {
    throw new Error("The PDGA scraper service is not running.");
  }
}

export async function previewPdgaPlayer(pdgaNumber: string) {
  const response = await scraperFetch("/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pdgaNumber }),
  });
  const data = (await response.json()) as { pdgaNumber?: string; found?: boolean; name?: string; error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? "Could not check that PDGA number.");
  }
  return {
    pdgaNumber: data.pdgaNumber ?? pdgaNumber,
    found: Boolean(data.found),
    name: data.name ?? "",
  };
}

export async function startPdgaJob(pdgaNumber: string) {
  const response = await scraperFetch("/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pdgaNumber }),
  });
  const data = (await response.json()) as PdgaJob & { error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? "Could not start the PDGA scrape.");
  }
  return data;
}

export async function getPdgaJob(jobId: string) {
  const response = await scraperFetch(`/jobs/${encodeURIComponent(jobId)}`);
  const data = (await response.json()) as PdgaJob & { error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? "Could not check the PDGA scrape.");
  }
  return data;
}
