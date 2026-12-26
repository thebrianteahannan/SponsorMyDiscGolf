import { searchAndSaveSocials } from "../lib/enrichBacklog";
import { getBacklogPlayer } from "../lib/playerBacklog";
import { runSocialFind } from "../lib/socialFind";
import { readSocialFindCatalog, writeSocialFindCatalog } from "../lib/socialFindStore";
import { supabaseRest } from "../lib/supabaseRest";

const pdgaNumber = (process.env.SOCIAL_WORKER_PDGA ?? "90265").replace(/\D/g, "");
const recheckMs = Number(process.env.SOCIAL_WORKER_RECHECK_MS ?? 30 * 60 * 1000);

type SocialJob = {
  id: string;
  kind?: string;
  payload?: { pdgaNumber?: string };
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function updateJob(id: string, patch: Record<string, unknown>) {
  await supabaseRest(`/rest/v1/scraper_jobs?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
  });
}

async function claimSocialJob() {
  const queued = await supabaseRest<SocialJob[]>(
    "/rest/v1/scraper_jobs?status=eq.queued&kind=in.(socials,social-discover)&order=created_at.asc&limit=1&select=*",
  );
  const job = queued[0];
  if (!job) return null;
  const claimed = await supabaseRest<SocialJob[]>(
    `/rest/v1/scraper_jobs?id=eq.${encodeURIComponent(job.id)}&status=eq.queued`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        status: "running",
        message: job.kind === "social-discover" ? "Finding popular disc golf socials…" : "Searching social accounts…",
        updated_at: new Date().toISOString(),
      }),
    },
  );
  return claimed[0] ?? null;
}

async function runSocialJob(job: SocialJob) {
  if (job.kind === "social-discover") {
    try {
      console.log("Finding popular disc golf social accounts…");
      const accounts = await runSocialFind();
      await updateJob(job.id, {
        status: "done",
        message: `Found ${accounts.length} social accounts.`,
        result: { count: accounts.length },
        error: null,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Social discovery failed.";
      const catalog = await readSocialFindCatalog().catch(() => null);
      await writeSocialFindCatalog({
        running: false,
        message,
        updatedAt: new Date().toISOString(),
        accounts: catalog?.accounts ?? [],
      }).catch(() => undefined);
      await updateJob(job.id, { status: "error", message, error: message });
    }
    return;
  }

  const number = String(job.payload?.pdgaNumber || "").replace(/\D/g, "");
  try {
    const player = number ? await getBacklogPlayer(number) : null;
    if (!player) throw new Error("That player is not in the backlog.");
    console.log(`Searching socials for ${player.name} #${player.pdgaNumber}…`);
    const saved = await searchAndSaveSocials(player.pdgaNumber, player.name, player.hometown, true);
    await updateJob(job.id, {
      status: "done",
      message: "Social search finished.",
      result: { pdgaNumber: player.pdgaNumber, socials: saved.socials, socialFollowers: saved.followers },
      error: null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Social search failed.";
    await updateJob(job.id, { status: "error", message, error: message });
  }
}

async function runOnce() {
  if (!pdgaNumber) {
    console.log("No PDGA number is configured for the social worker.");
    return;
  }

  const player = await getBacklogPlayer(pdgaNumber);
  if (!player) {
    console.log(`PDGA #${pdgaNumber} is not in the backlog.`);
    return;
  }
  if (player.socialsSearched) {
    console.log(`${player.name} #${player.pdgaNumber} already has a social search saved.`);
    return;
  }

  console.log(`Searching socials for ${player.name} #${player.pdgaNumber}…`);
  const saved = await searchAndSaveSocials(player.pdgaNumber, player.name, player.hometown, true);
  const found = Object.entries(saved.socials)
    .filter(([, url]) => url.trim())
    .map(([network, url]) => `${network}: ${url}`);
  console.log(
    found.length
      ? `Saved socials for ${player.name} #${player.pdgaNumber}: ${found.join(", ")}`
      : `No socials found for ${player.name} #${player.pdgaNumber}.`,
  );
}

async function main() {
  console.log(`Social worker watching PDGA #${pdgaNumber}.`);
  let nextOwnCheck = 0;
  for (;;) {
    try {
      const job = await claimSocialJob();
      if (job) {
        await runSocialJob(job);
        continue;
      }
      if (Date.now() >= nextOwnCheck) {
        await runOnce();
        nextOwnCheck = Date.now() + recheckMs;
      }
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
    }
    await sleep(2000);
  }
}

void main();
