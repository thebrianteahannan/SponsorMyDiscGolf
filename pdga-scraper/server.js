import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { previewPdgaPlayer, scrapePdgaPlayer } from "./scrape.js";
import { fetchPages } from "./fetchPage.js";

const PORT = Number(process.env.PORT || 4310);
const jobs = new Map();
let queue = Promise.resolve();

function send(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function enqueue(task) {
  const next = queue.then(task, task);
  queue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function runJob(job) {
  enqueue(async () => {
    job.status = "running";
    job.message = "Scraping the PDGA site…";
    try {
      job.result = await scrapePdgaPlayer(job.pdgaNumber, (message) => {
        job.message = message;
      });
      job.status = "done";
      job.message = "PDGA scrape finished.";
    } catch (error) {
      job.status = "error";
      job.error = error instanceof Error ? error.message : "PDGA scrape failed.";
      job.message = job.error;
    }
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);

  if (req.method === "GET" && url.pathname === "/health") {
    send(res, 200, { ok: true });
    return;
  }

  if (req.method === "POST" && url.pathname === "/fetch") {
    try {
      const body = await readJson(req);
      const urls = (Array.isArray(body.urls) ? body.urls : [body.url])
        .map((value) => String(value || "").trim())
        .filter((value) => /^https?:\/\//i.test(value))
        .slice(0, 8);
      if (!urls.length) {
        send(res, 400, { error: "Enter a URL to fetch." });
        return;
      }
      const pages = await enqueue(() =>
        Promise.race([
          fetchPages(urls),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Social page fetch timed out.")), 45000),
          ),
        ]),
      );
      send(res, 200, { pages });
    } catch (error) {
      send(res, 502, {
        error: error instanceof Error ? error.message : "Could not fetch that page.",
      });
    }
    return;
  }

  if (req.method === "POST" && url.pathname === "/preview") {
    try {
      const body = await readJson(req);
      const pdgaNumber = String(body.pdgaNumber || "").replace(/\D/g, "");
      if (!pdgaNumber) {
        send(res, 400, { error: "Enter a PDGA number." });
        return;
      }
      const preview = await enqueue(() => previewPdgaPlayer(pdgaNumber));
      send(res, 200, preview);
    } catch (error) {
      send(res, 502, {
        error: error instanceof Error ? error.message : "Could not check that PDGA number.",
      });
    }
    return;
  }

  if (req.method === "POST" && url.pathname === "/jobs") {
    try {
      const body = await readJson(req);
      const pdgaNumber = String(body.pdgaNumber || "").replace(/\D/g, "");
      if (!pdgaNumber) {
        send(res, 400, { error: "Enter a PDGA number." });
        return;
      }
      const job = {
        id: randomUUID(),
        pdgaNumber,
        status: "queued",
        message: "PDGA scrape queued.",
      };
      jobs.set(job.id, job);
      runJob(job);
      send(res, 202, { id: job.id, status: job.status, message: job.message });
    } catch {
      send(res, 400, { error: "Could not start the PDGA scrape." });
    }
    return;
  }

  const jobMatch = url.pathname.match(/^\/jobs\/([^/]+)$/);
  if (req.method === "GET" && jobMatch) {
    const job = jobs.get(jobMatch[1]);
    if (!job) {
      send(res, 404, { error: "That PDGA scrape job was not found." });
      return;
    }
    send(res, 200, {
      id: job.id,
      status: job.status,
      message: job.message,
      result: job.result,
      error: job.error,
    });
    return;
  }

  send(res, 404, { error: "Not found." });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`PDGA scraper listening on ${PORT}`);
});
