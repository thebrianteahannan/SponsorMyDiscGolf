import { isAdminPdga } from "@/lib/admin";
import type { PdgaLookup } from "@/lib/importPdga";
import { getPdgaJob, startPdgaJob } from "@/lib/pdga";
import { backlogToProfile, getBacklogPlayer, saveBacklogPlayer } from "@/lib/playerBacklog";

export async function POST(request: Request) {
  const body = (await request.json()) as { adminPdga?: string; pdgaNumber?: string };
  if (!isAdminPdga(body.adminPdga)) {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }
  const pdgaNumber = body.pdgaNumber?.replace(/\D/g, "") ?? "";
  if (!pdgaNumber) {
    return Response.json({ error: "Enter a PDGA number." }, { status: 400 });
  }
  const player = await getBacklogPlayer(pdgaNumber);
  if (!player) {
    return Response.json({ error: "That player is not in the backlog." }, { status: 404 });
  }

  try {
    const job = await startPdgaJob(pdgaNumber);
    return Response.json(job, { status: 202 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not queue the PDGA update." },
      { status: 502 },
    );
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (!isAdminPdga(url.searchParams.get("adminPdga"))) {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }
  const jobId = url.searchParams.get("jobId")?.trim() ?? "";
  if (!jobId) {
    return Response.json({ error: "Missing PDGA scrape job id." }, { status: 400 });
  }

  try {
    const job = await getPdgaJob(jobId);
    if (job.status === "done" && job.result?.pdgaNumber) {
      await saveBacklogPlayer(job.result.pdgaNumber, job.result as PdgaLookup, true);
      const player = await getBacklogPlayer(job.result.pdgaNumber);
      return Response.json({ ...job, player: player ? backlogToProfile(player) : undefined });
    }
    return Response.json(job);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not check the PDGA update." },
      { status: 502 },
    );
  }
}
