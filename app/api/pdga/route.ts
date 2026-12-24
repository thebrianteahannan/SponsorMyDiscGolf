import { getPdgaJob, startPdgaJob } from "@/lib/pdga";
import { getBacklogPlayer, saveBacklogPlayer } from "@/lib/playerBacklog";
import type { PdgaLookup } from "@/lib/importPdga";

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
        result: cached,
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
      await saveBacklogPlayer(job.result.pdgaNumber, job.result as PdgaLookup, true);
    }
    return Response.json(job);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not check the PDGA scrape." },
      { status: 502 },
    );
  }
}
