import { getPdgaJob, startPdgaJob } from "@/lib/pdga";
import { getBacklogPlayer, listBacklogPlayers, saveBacklogPlayer, savePlayerSocials } from "@/lib/playerBacklog";
import { findSocialCandidates } from "@/lib/socialDiscovery";
import { EMPTY_FOLLOWERS, EMPTY_SOCIALS, type SocialFollowers, type SocialLinks } from "@/lib/types";
import type { PdgaLookup } from "@/lib/importPdga";
import { stateFromHometown } from "@/lib/usStates";

type EnrichStatus = {
  running: boolean;
  current: string;
  state: string;
  done: number;
  total: number;
  message: string;
};

const status: EnrichStatus = {
  running: false,
  current: "",
  state: "",
  done: 0,
  total: 0,
  message: "",
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function needsPdgaHistory(player: {
  ratingHistory?: unknown[];
  pastTournaments?: unknown[];
  seasonPoints?: unknown;
}) {
  return !player.ratingHistory?.length || !player.pastTournaments?.length || !player.seasonPoints;
}

function playedThisYear(player: { tournamentsPlayedThisYear?: number }) {
  return (player.tournamentsPlayedThisYear ?? 0) > 0;
}

async function scrapePlayer(pdgaNumber: string) {
  const job = await startPdgaJob(pdgaNumber);
  for (let attempt = 0; attempt < 180; attempt += 1) {
    await sleep(1000);
    const current = await getPdgaJob(job.id);
    if (current.status === "error") {
      throw new Error(current.error ?? "PDGA scrape failed.");
    }
    if (current.status === "done" && current.result) {
      await saveBacklogPlayer(pdgaNumber, current.result as PdgaLookup, true);
      return;
    }
  }
  throw new Error("The PDGA scrape is taking longer than expected.");
}

function mergeSavedSocials(
  current: { socials?: SocialLinks; socialFollowers?: SocialFollowers },
  found: SocialLinks,
  foundFollowers: SocialFollowers,
) {
  const socials: SocialLinks = { ...EMPTY_SOCIALS, ...found };
  const followers: SocialFollowers = { ...EMPTY_FOLLOWERS, ...foundFollowers };
  for (const network of Object.keys(EMPTY_SOCIALS) as Array<keyof SocialLinks>) {
    const saved = current.socials?.[network]?.trim() ?? "";
    if (!saved) continue;
    socials[network] = saved;
    if (network !== "website") {
      followers[network] = current.socialFollowers?.[network] ?? followers[network] ?? 0;
    }
  }
  return { socials, followers };
}

export async function searchAndSaveSocials(
  pdgaNumber: string,
  name: string,
  hometown: string,
  keepExisting = false,
) {
  const result = await findSocialCandidates({
    name,
    hometown,
    pdgaNumber,
    needEmail: false,
    networks: ["facebook", "instagram", "youtube", "tiktok"],
  });
  const socials: SocialLinks = { ...EMPTY_SOCIALS };
  const followers: SocialFollowers = { ...EMPTY_FOLLOWERS };
  for (const candidate of result.candidates) {
    if (candidate.network === "website") {
      socials.website = candidate.url;
      continue;
    }
    socials[candidate.network] = candidate.url;
    followers[candidate.network] = candidate.followers || 0;
  }

  const current = keepExisting ? await getBacklogPlayer(pdgaNumber) : null;
  const merged = keepExisting && current ? mergeSavedSocials(current, socials, followers) : { socials, followers };
  await savePlayerSocials(pdgaNumber, merged.socials, merged.followers);
  if (result.photoUrl && !(keepExisting && current?.photoUrl)) {
    await saveBacklogPlayer(pdgaNumber, { photoUrl: result.photoUrl }, false);
  }
  return merged;
}

export function getEnrichStatus() {
  return { ...status };
}

export function beginBacklogJob(message: string) {
  status.running = true;
  status.current = "";
  status.state = "";
  status.done = 0;
  status.total = 0;
  status.message = message;
}

export function setBacklogProgress(patch: Partial<EnrichStatus>) {
  if (patch.current !== undefined) status.current = patch.current;
  if (patch.done !== undefined) status.done = patch.done;
  if (patch.total !== undefined) status.total = patch.total;
  if (patch.message !== undefined) status.message = patch.message;
}

export function finishBacklogJob(message: string) {
  status.running = false;
  status.current = "";
  status.state = "";
  status.message = message;
}

export async function enrichOnePlayer(pdgaNumber: string, force = false) {
  const players = await listBacklogPlayers();
  const player = players.find((item) => item.pdgaNumber === pdgaNumber.replace(/\D/g, ""));
  if (!player) throw new Error("That player is not in the backlog.");

  status.current = `${player.name} #${player.pdgaNumber}`;
  status.message = "Updating PDGA data…";
  if (force || needsPdgaHistory(player)) {
    await scrapePlayer(player.pdgaNumber);
  }

  const latest = (await listBacklogPlayers()).find((item) => item.pdgaNumber === player.pdgaNumber) ?? player;
  if ((force || !latest.socialsSearched) && playedThisYear(latest)) {
    status.message = "Searching for social accounts…";
    await searchAndSaveSocials(latest.pdgaNumber, latest.name, latest.hometown);
  }
}

function inState(hometown: string | undefined, state: string) {
  return !state || stateFromHometown(hometown ?? "") === state;
}

export async function startBacklogEnrichment(force = false, state = "") {
  if (status.running) return getEnrichStatus();
  beginBacklogJob(state ? `Starting ${state} update…` : "Starting backlog update…");
  status.state = state;

  void (async () => {
    try {
      const players = (await listBacklogPlayers()).filter((player) => inState(player.hometown, state));
      const missingHistory = players.filter((player) => force || needsPdgaHistory(player));
      status.total = missingHistory.length;
      for (const player of missingHistory) {
        try {
          status.current = `${player.name} #${player.pdgaNumber}`;
          status.message = "Updating PDGA data…";
          await scrapePlayer(player.pdgaNumber);
        } catch (error) {
          status.message = error instanceof Error ? error.message : "Could not update that player.";
        }
        status.done += 1;
      }
      const latestPlayers = (await listBacklogPlayers()).filter((player) => inState(player.hometown, state));
      const missingSocials = latestPlayers.filter(
        (player) => (force || !player.socialsSearched) && playedThisYear(player),
      );
      status.total = missingHistory.length + missingSocials.length;
      for (const player of missingSocials) {
        try {
          status.current = `${player.name} #${player.pdgaNumber}`;
          status.message = "Searching for social accounts…";
          await searchAndSaveSocials(player.pdgaNumber, player.name, player.hometown);
        } catch (error) {
          status.message = error instanceof Error ? error.message : "Could not update that player.";
        }
        status.done += 1;
      }
      finishBacklogJob("Backlog update finished.");
    } catch (error) {
      finishBacklogJob(error instanceof Error ? error.message : "Backlog update failed.");
    }
  })();

  return getEnrichStatus();
}
