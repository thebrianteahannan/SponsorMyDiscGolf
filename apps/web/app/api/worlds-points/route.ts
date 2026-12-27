import { getBacklogPlayer } from "@/lib/playerBacklog";
import { estimateCurrentYearPoints } from "@/lib/estimatePoints";
import { enqueueScraperJob, type ScraperJob } from "@/lib/scraperJobs";
import { requestAdmin } from "@/lib/securityAuth";
import { getAuthUser } from "@/lib/supabaseAuth";
import { supabaseRest } from "@/lib/supabaseRest";

const headers = { "Cache-Control": "private, no-store" };
const starting = new Map<string, Promise<void>>();

export async function GET(request: Request) {
  const number = new URL(request.url).searchParams.get("pdgaNumber")?.trim() ?? "";
  if (!/^\d+$/.test(number) || number === "0") {
    return Response.json({ error: "Enter a PDGA number." }, { status: 400, headers });
  }
  try {
    const player = await getBacklogPlayer(number);
    if (!player) return Response.json({ error: "Player not found." }, { status: 404, headers });
    if (!player.hasProfile && player.userId) {
      const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
      const owner = token ? (await getAuthUser(token))?.id === player.userId : false;
      if (!owner && !(await requestAdmin(request))) {
        return Response.json({ error: "Player not found." }, { status: 404, headers });
      }
    }

    if (new URL(request.url).searchParams.get("estimate") === "1" && !player.seasonPoints) {
      const data = await estimateCurrentYearPoints(player);
      return Response.json({ status: data ? "estimated" : "unavailable", data }, { headers });
    }

    if (player.seasonPoints) {
      return Response.json(
        {
          status: "done",
          data: {
            seasonPoints: player.seasonPoints,
            previousSeasonPoints: player.previousSeasonPoints,
            pastTournaments: player.pastTournaments ?? [],
            classification: player.classification,
            membershipStatus: player.membershipStatus,
            country: player.country,
          },
        },
        { headers },
      );
    }

    await starting.get(number);
    const jobs = await supabaseRest<Array<ScraperJob & { created_at: string }>>(
      `/rest/v1/scraper_jobs?kind=eq.points&payload->>pdgaNumber=eq.${encodeURIComponent(number)}&select=id,status,created_at&order=created_at.desc&limit=1`,
    );
    const job = jobs[0];
    const age = job ? Date.now() - new Date(job.created_at).getTime() : Infinity;
    if (job && (job.status === "queued" || job.status === "running") && age < 15 * 60 * 1000) {
      return Response.json({ status: "loading" }, { headers });
    }
    if (job?.status === "error" && age < 5 * 60 * 1000) {
      return Response.json({ status: "error" }, { headers });
    }

    const concurrent = starting.get(number);
    if (concurrent) {
      await concurrent;
    } else {
      const start = enqueueScraperJob("points", { pdgaNumber: number }).then(() => undefined);
      starting.set(number, start);
      try {
        await start;
      } finally {
        starting.delete(number);
      }
    }
    return Response.json({ status: "loading" }, { headers });
  } catch {
    return Response.json({ status: "error" }, { status: 502, headers });
  }
}
