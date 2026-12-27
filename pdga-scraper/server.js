import { createServer } from "node:http";
import { fetchDirectoryPage, previewPdgaPlayer, scrapePdgaPlayer } from "./scrape.js";
import { fetchPages } from "./fetchPage.js";
import { closePointsBrowser } from "./points.js";
import { createPointsBackfill } from "./pointsBackfill.js";

const PORT = Number(process.env.PORT || 4310);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured.");
  return { url: url.replace(/\/$/, ""), key };
}

async function supabaseRest(path, init = {}) {
  const { url, key } = supabaseConfig();
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("Authorization", `Bearer ${key}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`${url}${path}`, { ...init, headers });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const message = data && typeof data === "object" && data.message ? String(data.message) : text;
    throw new Error(message || `Supabase request failed (${response.status}).`);
  }
  return data;
}

async function updateJob(id, patch) {
  await supabaseRest(`/rest/v1/scraper_jobs?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
  });
}

async function claimJob() {
  const queued = await supabaseRest(
    "/rest/v1/scraper_jobs?status=eq.queued&kind=in.(preview,pdga,career-stats,points,directory,fetch)&order=created_at.asc&limit=1&select=*",
  );
  const job = queued[0];
  if (!job) return null;
  const claimed = await supabaseRest(
    `/rest/v1/scraper_jobs?id=eq.${encodeURIComponent(job.id)}&status=eq.queued`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        status: "running",
        message: "Working…",
        updated_at: new Date().toISOString(),
      }),
    },
  );
  return claimed[0] ?? null;
}

async function runJob(job) {
  try {
    if (job.kind === "preview") {
      const pdgaNumber = String(job.payload?.pdgaNumber || "").replace(/\D/g, "");
      const result = await previewPdgaPlayer(pdgaNumber);
      await updateJob(job.id, { status: "done", message: "PDGA preview finished.", result, error: null });
      return;
    }

    if (job.kind === "pdga") {
      const pdgaNumber = String(job.payload?.pdgaNumber || "").replace(/\D/g, "");
      await updateJob(job.id, { message: "Scraping the PDGA site…" });
      const result = await scrapePdgaPlayer(pdgaNumber, (message) => {
        void updateJob(job.id, { message });
      });
      await updateJob(job.id, { status: "done", message: "PDGA scrape finished.", result, error: null });
      return;
    }

    if (job.kind === "career-stats") {
      const pdgaNumber = String(job.payload?.pdgaNumber || "").replace(/\D/g, "");
      if (!pdgaNumber) throw new Error("Enter a PDGA number.");
      const scraped = await scrapePdgaPlayer(pdgaNumber);
      const careerStats = scraped.careerStats;
      if (!careerStats || careerStats.thousandRatedRounds === undefined) {
        throw new Error("Could not read the player's career statistics from PDGA.");
      }
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const rows = await supabaseRest(
          `/rest/v1/players?pdga_number=eq.${encodeURIComponent(pdgaNumber)}&select=data,updated_at`,
        );
        const row = rows[0];
        if (!row) break;
        const saved = await supabaseRest(
          `/rest/v1/players?pdga_number=eq.${encodeURIComponent(pdgaNumber)}&updated_at=eq.${encodeURIComponent(row.updated_at)}`,
          {
            method: "PATCH",
            headers: { Prefer: "return=representation" },
            body: JSON.stringify({
              data: { ...row.data, careerStats },
              updated_at: new Date().toISOString(),
            }),
          },
        );
        if (saved?.length) break;
        if (attempt === 4) throw new Error("Could not save the player's career statistics.");
      }
      await updateJob(job.id, {
        status: "done",
        message: "Career statistics finished.",
        result: { pdgaNumber, careerStats },
        error: null,
      });
      return;
    }

    if (job.kind === "points") {
      const pdgaNumber = String(job.payload?.pdgaNumber || "").replace(/\D/g, "");
      if (!pdgaNumber) throw new Error("Enter a PDGA number.");
      try {
        await pointsBackfill.savePlayer(pdgaNumber);
      } finally {
        await closePointsBrowser();
      }
      await updateJob(job.id, {
        status: "done",
        message: "Tournament points finished.",
        result: { pdgaNumber },
        error: null,
      });
      return;
    }

    if (job.kind === "directory") {
      const url = String(job.payload?.url || "").trim();
      if (!/^https:\/\/www\.pdga\.com\/players\?/i.test(url)) throw new Error("Enter a PDGA player directory URL.");
      await updateJob(job.id, { message: "Opening the PDGA player directory…" });
      const html = await fetchDirectoryPage(
        url,
        (message) => {
          void updateJob(job.id, { message });
        },
        String(job.payload?.stateName || ""),
      );
      await updateJob(job.id, { status: "done", message: "PDGA directory page finished.", result: { html }, error: null });
      return;
    }

    if (job.kind === "fetch") {
      const urls = (Array.isArray(job.payload?.urls) ? job.payload.urls : [])
        .map((value) => String(value || "").trim())
        .filter((value) => /^https?:\/\//i.test(value))
        .slice(0, 8);
      if (!urls.length) throw new Error("Enter a URL to fetch.");
      await updateJob(job.id, { message: "Fetching social pages…" });
      const pages = await Promise.race([
        fetchPages(urls),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Social page fetch timed out.")), 45000),
        ),
      ]);
      await updateJob(job.id, {
        status: "done",
        message: "Page fetch finished.",
        result: { pages },
        error: null,
      });
      return;
    }

    throw new Error("Unknown scraper job.");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Scraper job failed.";
    await updateJob(job.id, { status: "error", message, error: message });
  }
}

const pointsBackfill = createPointsBackfill(supabaseRest, updateJob);

async function workLoop() {
  for (;;) {
    try {
      const job = await claimJob();
      if (job) {
        await closePointsBrowser();
        await runJob(job);
      } else if (!(await pointsBackfill.step())) {
        await closePointsBrowser();
        await sleep(1000);
      }
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      await closePointsBrowser().catch(() => undefined);
      await sleep(2000);
    }
  }
}

const server = createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found." }));
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`PDGA scraper listening on ${PORT}`);
  void workLoop();
});
