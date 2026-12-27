import { closePointsBrowser, mergePlayerPoints, scrapePlayerPoints } from "./points.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PHASES = [
  "has_profile=eq.true&data->tournamentsPlayedThisYear=gt.0",
  "complete=eq.true&data->tournamentsPlayedThisYear=gt.0",
  "complete=eq.false&data->tournamentsPlayedThisYear=gt.0",
];

export function createPointsBackfill(db, updateJob) {
  let pending = [];
  let pausedUntil = 0;
  let consecutiveErrors = 0;
  let idleUntil = 0;

  async function savePlayer(pdgaNumber) {
    const path = `/rest/v1/players?pdga_number=eq.${encodeURIComponent(pdgaNumber)}`;
    const initial = await db(`${path}&select=data`);
    if (!initial[0]) return null;
    if (initial[0].data.seasonPoints) return initial[0].data;

    const points = await scrapePlayerPoints(pdgaNumber);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const rows = await db(`${path}&select=data,updated_at`);
      const row = rows[0];
      if (!row) return null;
      if (row.data.seasonPoints) return row.data;
      const data = mergePlayerPoints(row.data, points);
      const saved = await db(
        `${path}&updated_at=eq.${encodeURIComponent(row.updated_at)}&select=pdga_number`,
        {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ data, updated_at: new Date().toISOString() }),
        },
      );
      if (saved?.length) return data;
    }
    throw new Error("Could not save the player's tournament points.");
  }

  async function step() {
    if (Date.now() < pausedUntil || Date.now() < idleUntil) return false;
    const jobs = await db(
      "/rest/v1/scraper_jobs?kind=eq.points-backfill&status=eq.running&order=created_at.asc&limit=1&select=*",
    );
    const job = jobs[0];
    if (!job) {
      pending = [];
      idleUntil = Date.now() + 10000;
      return false;
    }

    const progress = { ...job.payload };
    let phase = progress.phase ?? 0;
    while (!pending.length && phase < PHASES.length) {
      const cursor = progress.cursor || "";
      const rows = await db(
        `/rest/v1/players?${PHASES[phase]}&data->seasonPoints=is.null&pdga_number=neq.0` +
          (cursor ? `&pdga_number=gt.${encodeURIComponent(cursor)}` : "") +
          "&select=pdga_number&order=pdga_number.asc&limit=100",
      );
      if (rows.length) {
        pending = rows.map((row) => row.pdga_number);
        break;
      }
      phase += 1;
      progress.phase = phase;
      progress.cursor = "";
    }

    if (!pending.length) {
      await updateJob(job.id, {
        status: "done",
        payload: progress,
        message: "Tournament points backfill finished.",
      });
      await closePointsBrowser();
      return false;
    }

    const pdgaNumber = pending.shift();
    try {
      const saved = await savePlayer(pdgaNumber);
      if (saved) progress.saved = (progress.saved ?? 0) + 1;
      consecutiveErrors = 0;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      consecutiveErrors += 1;
      console.error(`Could not load tournament points for ${pdgaNumber}: ${message}`);
      if (consecutiveErrors >= 5) {
        // Retry this player after pausing, in case PDGA is temporarily unavailable.
        pending.unshift(pdgaNumber);
        pausedUntil = Date.now() + 5 * 60 * 1000;
        consecutiveErrors = 0;
        await closePointsBrowser();
        await updateJob(job.id, { message: `Paused temporarily: ${message}` });
        return false;
      }
      progress.failed = (progress.failed ?? 0) + 1;
      progress.failedPlayers = [...(progress.failedPlayers ?? []), pdgaNumber].slice(-100);
    }

    progress.processed = (progress.processed ?? 0) + 1;
    progress.cursor = pdgaNumber;
    // Respect a stop requested while this player was being processed.
    const latest = await db(`/rest/v1/scraper_jobs?id=eq.${job.id}&select=status`);
    await updateJob(job.id, {
      payload: progress,
      message: `Saved tournament points for ${progress.saved ?? 0} players.`,
      ...(latest[0]?.status ? { status: latest[0].status } : {}),
    });
    await sleep(300);
    return true;
  }

  return { savePlayer, step };
}
