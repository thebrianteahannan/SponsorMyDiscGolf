import { searchAndSaveSocials } from "../lib/enrichBacklog";
import { getBacklogPlayer } from "../lib/playerBacklog";

const pdgaNumber = (process.env.SOCIAL_WORKER_PDGA ?? "90265").replace(/\D/g, "");
const recheckMs = Number(process.env.SOCIAL_WORKER_RECHECK_MS ?? 30 * 60 * 1000);

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
  for (;;) {
    try {
      await runOnce();
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
    }
    await sleep(recheckMs);
  }
}

void main();
