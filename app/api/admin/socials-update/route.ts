import { isAdminPdga } from "@/lib/admin";
import { backlogToProfile, getBacklogPlayer } from "@/lib/playerBacklog";
import { enqueueScraperJob, getScraperJob } from "@/lib/scraperJobs";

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
    const job = await enqueueScraperJob("socials", { pdgaNumber });
    return Response.json(
      { id: job.id, status: job.status, message: job.message || "Social search queued." },
      { status: 202 },
    );
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not queue the social search." },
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
    return Response.json({ error: "Missing social search job id." }, { status: 400 });
  }

  try {
    const job = await getScraperJob<{ pdgaNumber?: string }>(jobId);
    if (!job || job.kind !== "socials") {
      return Response.json({ error: "That social search job was not found." }, { status: 404 });
    }
    if (job.status === "done" && job.result?.pdgaNumber) {
      const player = await getBacklogPlayer(job.result.pdgaNumber);
      return Response.json({
        id: job.id,
        status: job.status,
        message: job.message,
        player: player ? backlogToProfile(player) : undefined,
      });
    }
    return Response.json({
      id: job.id,
      status: job.status,
      message: job.message,
      error: job.error ?? undefined,
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not check the social search." },
      { status: 502 },
    );
  }
}
