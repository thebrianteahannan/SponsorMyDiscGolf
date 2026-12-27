import { getBacklogPlayer } from "@/lib/playerBacklog";
import { enqueueScraperJob, type ScraperJob } from "@/lib/scraperJobs";
import { requestAdmin } from "@/lib/securityAuth";
import { getAuthUser } from "@/lib/supabaseAuth";
import { supabaseRest } from "@/lib/supabaseRest";
import type { CareerStats } from "@/lib/types";

type CareerJob = ScraperJob<{ pdgaNumber: string; careerStats: CareerStats }> & { created_at: string };

const headers = { "Cache-Control": "private, no-store" };
const starting = new Map<string, Promise<void>>();

async function handle(request: Request) {
  const number = new URL(request.url).searchParams.get("pdgaNumber")?.trim() ?? "";
  if (!/^\d+$/.test(number)) {
    return Response.json({ error: "Enter a PDGA number." }, { status: 400, headers });
  }

  try {
    const player = await getBacklogPlayer(number);
    if (player) {
      if (!player.hasProfile && player.userId) {
        const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
        const owner = token ? (await getAuthUser(token))?.id === player.userId : false;
        if (!owner && !(await requestAdmin(request))) {
          return Response.json({ error: "Player not found." }, { status: 404, headers });
        }
      }
    } else {
      const { findFeaturedPlayer } = await import("@/lib/weeklyFeatured");
      if (!(await findFeaturedPlayer(number))) {
        return Response.json({ error: "Player not found." }, { status: 404, headers });
      }
    }

    if (player?.careerStats?.pdgaNumber === number && player.careerStats.thousandRatedRounds !== undefined) {
      return Response.json({ status: "done", careerStats: player.careerStats }, { headers });
    }

    const pending = starting.get(number);
    if (pending) await pending;

    const jobs = await supabaseRest<CareerJob[]>(
      `/rest/v1/scraper_jobs?kind=eq.career-stats&payload->>pdgaNumber=eq.${encodeURIComponent(number)}&select=*&order=created_at.desc&limit=1`,
    );
    const job = jobs[0];
    const age = job ? Date.now() - new Date(job.created_at).getTime() : Infinity;

    if (job?.status === "done" && job.result?.careerStats) {
      return Response.json({ status: "done", careerStats: job.result.careerStats }, { headers });
    }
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
      const start = enqueueScraperJob("career-stats", { pdgaNumber: number }).then(() => undefined);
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

export const GET = handle;
