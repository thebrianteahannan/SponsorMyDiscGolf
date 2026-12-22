import { getPdgaJob, startPdgaJob } from "@/lib/pdga";
import type { PdgaLookup } from "@/lib/importPdga";
import { attachPlayerSocial, getBacklogPlayer, saveBacklogPlayer, searchBacklogPlayers } from "@/lib/playerBacklog";
import { looksLikePersonName, pdgaNumberFrom, personNameFrom } from "@/lib/socialFindParse";
import type { SocialFindAccount } from "@/lib/socialFindTypes";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function exactName(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

async function waitForPdga(pdgaNumber: string) {
  const job = await startPdgaJob(pdgaNumber);
  for (let attempt = 0; attempt < 180; attempt += 1) {
    await sleep(1000);
    const current = await getPdgaJob(job.id);
    if (current.status === "error") throw new Error(current.error ?? "PDGA scrape failed.");
    if (current.status === "done" && current.result) {
      await saveBacklogPlayer(pdgaNumber, current.result as PdgaLookup, true);
      return getBacklogPlayer(pdgaNumber);
    }
  }
  throw new Error("The PDGA scrape is taking longer than expected.");
}

export async function matchAndLoadAccount(account: SocialFindAccount): Promise<SocialFindAccount> {
  const bioNumber = pdgaNumberFrom(`${account.displayName} ${account.bio} ${account.handle}`);
  const guessedName = personNameFrom(account.displayName);
  let pdgaNumber = bioNumber;
  let playerName = "";
  let note = "";

  if (pdgaNumber) {
    const existing = await getBacklogPlayer(pdgaNumber);
    playerName = existing?.name ?? guessedName;
  } else if (looksLikePersonName(guessedName)) {
    const matches = (await searchBacklogPlayers("", guessedName)).filter(
      (player: { name: string; pdgaNumber: string }) => exactName(player.name) === exactName(guessedName),
    );
    if (matches.length === 1) {
      pdgaNumber = matches[0].pdgaNumber;
      playerName = matches[0].name;
    } else if (matches.length > 1) {
      return { ...account, status: "unmatched", note: "Several PDGA players share this name. Open the social to confirm." };
    }
  }

  if (!pdgaNumber) {
    return {
      ...account,
      status: "unmatched",
      note: note || "Open the social to see who this is.",
    };
  }

  const already = await getBacklogPlayer(pdgaNumber);
  let player = already;
  let status: SocialFindAccount["status"] = already ? "already-loaded" : "matched";
  if (!already) {
    try {
      player = await waitForPdga(pdgaNumber);
      status = player ? "loaded" : "matched";
    } catch (error) {
      return {
        ...account,
        pdgaNumber,
        playerName,
        status: "matched",
        note: error instanceof Error ? error.message : "Matched PDGA, but the player is not loaded yet.",
      };
    }
  }

  if (player) {
    await attachPlayerSocial(player.pdgaNumber, account.network, account.url, account.followers);
    return {
      ...account,
      pdgaNumber: player.pdgaNumber,
      playerName: player.name,
      playerSlug: player.slug,
      status,
      note: status === "loaded" ? "Loaded from PDGA and saved this social." : "Already in the backlog.",
    };
  }

  return { ...account, pdgaNumber, playerName, status: "matched", note: "Matched PDGA, but the player is not loaded yet." };
}
