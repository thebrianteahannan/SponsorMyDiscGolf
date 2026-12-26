import { beginBacklogJob, finishBacklogJob, getEnrichStatus, setBacklogProgress } from "@/lib/enrichBacklog";
import { listYearEvents, playersFromEvent, type LivePlayer } from "@/lib/pdgaLive";
import { listCoveragePlayers, writeQuickPlayers, type BacklogPlayer } from "@/lib/playerBacklog";
import { readQuickLoadProgress, writeLastQuickLoadAt, writeQuickLoadProgress } from "@/lib/quickLoadStore";
import { stateFromHometown } from "@/lib/usStates";

let stopRequested = false;

export function requestQuickLoadStop() {
  stopRequested = true;
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function mergeQuickPlayer(incoming: LivePlayer, year: number): BacklogPlayer {
  const now = new Date().toISOString();
  return {
    pdgaNumber: incoming.pdgaNumber,
    slug: `${slugify(incoming.name) || "player"}-${incoming.pdgaNumber}`,
    name: incoming.name,
    hometown: incoming.hometown,
    rating: incoming.rating,
    division: incoming.division as BacklogPlayer["division"],
    tournamentsPlayedThisYear: year === 2026 ? 1 : 0,
    upcomingTournaments: [],
    pastTournaments: [],
    complete: false,
    updatedAt: now,
  };
}

async function noteProgress(year: number, patch: { done?: number; total?: number; saved?: number; message?: string; current?: string; eventIds?: string[] }) {
  setBacklogProgress(patch);
  await writeQuickLoadProgress(year, {
    running: true,
    ...(patch.done !== undefined ? { done: patch.done } : {}),
    ...(patch.total !== undefined ? { total: patch.total } : {}),
    ...(patch.saved !== undefined ? { saved: patch.saved } : {}),
    ...(patch.message !== undefined ? { message: patch.message } : {}),
    ...(patch.eventIds !== undefined ? { eventIds: patch.eventIds } : {}),
  }).catch(() => undefined);
}

async function runQuickLoad(year: number) {
  const savedProgress = await readQuickLoadProgress(year);
  let events = savedProgress.eventIds;
  let done = savedProgress.finishedAt ? 0 : savedProgress.done;
  let saved = savedProgress.finishedAt ? 0 : savedProgress.saved;
  if (!events.length || savedProgress.finishedAt) {
    events = await listYearEvents(year, (count) => {
      void noteProgress(year, { message: `Listing ${year} tournaments… ${count} found.` });
    });
    done = 0;
    saved = 0;
    await noteProgress(year, {
      done,
      total: events.length,
      saved,
      eventIds: events,
      message: `Found ${events.length} tournaments from ${year}.`,
    });
  } else {
    await noteProgress(year, {
      done,
      total: events.length,
      saved,
      message: `Continuing ${year} load from tournament ${done + 1} of ${events.length}.`,
    });
  }

  const existing = new Set((await listCoveragePlayers()).map((player) => player.pdga_number));
  const pending: BacklogPlayer[] = [];
  const flush = async () => {
    if (!pending.length) return;
    await writeQuickPlayers(pending.splice(0, pending.length));
  };

  for (let index = done; index < events.length; index += 1) {
    if (stopRequested) {
      await writeQuickLoadProgress(year, {
        running: false,
        done,
        total: events.length,
        saved,
        message: `Load stopped at ${done} of ${events.length}.`,
      }).catch(() => undefined);
      finishBacklogJob(`Load stopped at ${done} of ${events.length}.`);
      return;
    }
    const tournId = events[index];
    try {
      const players = await playersFromEvent(tournId);
      for (const player of players) {
        if (!stateFromHometown(player.hometown) || existing.has(player.pdgaNumber)) continue;
        existing.add(player.pdgaNumber);
        saved += 1;
        pending.push(mergeQuickPlayer(player, year));
      }
      await flush();
    } catch (error) {
      await noteProgress(year, {
        message: error instanceof Error ? error.message : "Could not read that tournament.",
      });
    }
    done = index + 1;
    if (done === events.length || done % 5 === 0) {
      await noteProgress(year, {
        done,
        total: events.length,
        saved,
        current: `Tournament ${tournId}`,
        message: `Saved ${saved} new US players from ${year} results.`,
      });
    } else {
      setBacklogProgress({
        done,
        total: events.length,
        current: `Tournament ${tournId}`,
        message: `Saved ${saved} new US players from ${year} results.`,
      });
    }
  }

  await flush();
  await writeLastQuickLoadAt(year);
  finishBacklogJob(`Quick load finished. ${saved} new players saved from ${year} tournaments.`);
}

export async function startQuickLoad(year: number) {
  if (getEnrichStatus().running) return getEnrichStatus();
  stopRequested = false;
  beginBacklogJob(`Listing ${year} tournaments…`);
  await writeQuickLoadProgress(year, { running: true, message: `Listing ${year} tournaments…` }).catch(() => undefined);

  void (async () => {
    try {
      await runQuickLoad(year);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Quick load failed.";
      await writeQuickLoadProgress(year, { running: false, message }).catch(() => undefined);
      finishBacklogJob(message);
    }
  })();

  return getEnrichStatus();
}
