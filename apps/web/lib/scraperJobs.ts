import { supabaseRest } from "@/lib/supabaseRest";

export type ScraperJobKind =
  | "preview"
  | "pdga"
  | "career-stats"
  | "points"
  | "fetch"
  | "directory"
  | "socials"
  | "social-discover"
  | "social-catalog"
  | "quick-load-2026"
  | "quick-load-2025";
export type ScraperJobStatus = "queued" | "running" | "done" | "error";

export type ScraperJob<T = unknown> = {
  id: string;
  kind: ScraperJobKind;
  payload: Record<string, unknown>;
  status: ScraperJobStatus;
  message: string;
  result: T | null;
  error: string | null;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function enqueueScraperJob(kind: ScraperJobKind, payload: Record<string, unknown>) {
  const rows = await supabaseRest<ScraperJob[]>("/rest/v1/scraper_jobs", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      kind,
      payload,
      status: "queued",
      message: "Waiting for the scraper.",
    }),
  });
  const job = rows[0];
  if (!job) throw new Error("Could not queue the scraper job.");
  return job;
}

export async function getScraperJob<T = unknown>(id: string) {
  const rows = await supabaseRest<Array<ScraperJob<T>>>(
    `/rest/v1/scraper_jobs?id=eq.${encodeURIComponent(id)}&select=*`,
  );
  return rows[0] ?? null;
}

export async function waitForScraperJob<T>(id: string, timeoutMs: number) {
  const started = Date.now();
  let claimed = false;

  while (Date.now() - started < timeoutMs) {
    const job = await getScraperJob<T>(id);
    if (!job) throw new Error("That scraper job was not found.");
    if (job.status === "running" || job.status === "done" || job.status === "error") claimed = true;
    if (job.status === "done") return job;
    if (job.status === "error") throw new Error(job.error || "The scraper job failed.");
    if (!claimed && Date.now() - started > 15000) {
      throw new Error("The PDGA scraper service is not running.");
    }
    await sleep(500);
  }

  throw new Error("The scraper is taking longer than expected.");
}

export async function runScraperJob<T>(kind: ScraperJobKind, payload: Record<string, unknown>, timeoutMs: number) {
  const job = await enqueueScraperJob(kind, payload);
  return waitForScraperJob<T>(job.id, timeoutMs);
}
