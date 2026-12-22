import { isAdminPdga } from "@/lib/admin";
import { enrichOnePlayer, getEnrichStatus, startBacklogEnrichment } from "@/lib/enrichBacklog";
import { backlogToProfile, listBacklogPlayersForState, listCoveragePlayers } from "@/lib/playerBacklog";
import { startQuickLoad2026 } from "@/lib/quickLoad2026";
import { stateFromHometown, US_STATES } from "@/lib/usStates";

function adminFrom(request: Request) {
  const url = new URL(request.url);
  return isAdminPdga(url.searchParams.get("adminPdga"));
}

export async function GET(request: Request) {
  if (!adminFrom(request)) {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }
  const url = new URL(request.url);
  const state = (url.searchParams.get("state") ?? "").toUpperCase();
  const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  if (query) {
    const players = (await listBacklogPlayersForState(state, query)).map(backlogToProfile);
    return Response.json({ players, enrich: getEnrichStatus() });
  }
  const coverageRows = await listCoveragePlayers();
  const coverage = US_STATES.map((item) => {
    const loadedPlayers = coverageRows.filter((player) => stateFromHometown(player.hometown ?? "") === item.abbr);
    const pdgaReady = loadedPlayers.filter((player) => player.complete).length;
    const socialReady = loadedPlayers.filter((player) => player.socials_searched).length;
    return {
      abbr: item.abbr,
      name: item.name,
      members: item.members2025,
      loaded: loadedPlayers.length,
      pdgaReady,
      socialReady,
    };
  });
  const players = state ? (await listBacklogPlayersForState(state)).map(backlogToProfile) : [];
  return Response.json({
    players,
    playerCount: coverageRows.length,
    enrich: getEnrichStatus(),
    coverage,
  });
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    adminPdga?: string;
    pdgaNumber?: string;
    force?: boolean;
    state?: string;
    quickLoad?: boolean;
  };
  if (!isAdminPdga(body.adminPdga)) {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }

  if (body.pdgaNumber) {
    try {
      await enrichOnePlayer(body.pdgaNumber, true);
      return Response.json({ ok: true, enrich: getEnrichStatus() });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "Could not update that player." },
        { status: 502 },
      );
    }
  }

  if (body.quickLoad) {
    const enrich = await startQuickLoad2026();
    return Response.json({ ok: true, enrich });
  }

  const enrich = await startBacklogEnrichment(Boolean(body.force), (body.state ?? "").toUpperCase());
  return Response.json({ ok: true, enrich });
}
