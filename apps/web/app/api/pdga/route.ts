import { getPdgaJob, startPdgaJob } from "@/lib/pdga";
import { getBacklogPlayer, saveBacklogPlayer } from "@/lib/playerBacklog";
import type { PdgaLookup } from "@/lib/importPdga";

const PUBLIC_LOOKUP_FIELDS = [
  "pdgaNumber", "name", "hometown", "photoUrl", "rating", "highestRating", "ratingHistory",
  "division", "classification", "membershipStatus", "country", "seasonPoints", "previousSeasonPoints",
  "tournamentsPlayedThisYear", "tournamentsPlayedPreviousYear", "upcomingTournaments",
  "pastTournaments", "accomplishments", "careerStats",
] as const;

function publicLookup(data: Record<string, unknown>, claimed: boolean) {
  const result: Record<string, unknown> = {};
  for (const field of PUBLIC_LOOKUP_FIELDS) {
    if (data[field] !== undefined) result[field] = data[field];
  }
  if (!claimed) {
    for (const field of ["contactEmail", "bio", "socials", "socialFollowers", "socialsSearched"]) {
      if (data[field] !== undefined) result[field] = data[field];
    }
  }
  return result;
}

export async function POST(request: Request) {
  const body = (await request.json()) as { pdgaNumber?: string };
  const pdgaNumber = body.pdgaNumber?.trim() ?? "";
  const number = pdgaNumber.replace(/\D/g, "");
  if (!number) {
    return Response.json({ error: "Enter a PDGA number." }, { status: 400 });
  }

  try {
    const cached = await getBacklogPlayer(number);
    if (
      cached?.complete &&
      (cached.ratingHistory?.length || cached.pastTournaments?.length) &&
      cached.seasonPoints
    ) {
      return Response.json({
        status: "done",
        message: "Loaded saved PDGA profile.",
        result: publicLookup(cached as unknown as Record<string, unknown>, Boolean(cached.userId || cached.hasProfile)),
        cached: true,
      });
    }

    const job = await startPdgaJob(number);
    return Response.json(job, { status: 202 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not start the PDGA scrape." },
      { status: 502 },
    );
  }
}

export async function GET(request: Request) {
  const jobId = new URL(request.url).searchParams.get("jobId")?.trim() ?? "";
  if (!jobId) {
    return Response.json({ error: "Missing PDGA scrape job id." }, { status: 400 });
  }

  try {
    const job = await getPdgaJob(jobId);
    if (job.status === "done" && job.result?.pdgaNumber) {
      const saved = await saveBacklogPlayer(job.result.pdgaNumber, job.result as PdgaLookup, true);
      return Response.json({
        ...job,
        result: publicLookup(job.result as unknown as Record<string, unknown>, Boolean(saved?.userId || saved?.hasProfile)),
      });
    }
    return Response.json(job);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not check the PDGA scrape." },
      { status: 502 },
    );
  }
}
