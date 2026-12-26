import { isAdminPdga } from "@/lib/admin";
import { adminSearchNeedle, searchAdminPlayers, warmAdminPlayerSearch } from "@/lib/adminPlayerSearch";
import { enrichOnePlayer, getEnrichStatus, startBacklogEnrichment } from "@/lib/enrichBacklog";
import {
  backlogToProfile,
  getBacklogPlayer,
  listBacklogPlayersForState,
  listCoveragePlayers,
  listStatePlayers,
} from "@/lib/playerBacklog";
import { ranksForSearch, type PlayerSort } from "@/lib/playerRank";
import { requestQuickLoadStop, startQuickLoad } from "@/lib/quickLoad2026";
import { readQuickLoadProgress } from "@/lib/quickLoadStore";
import { EMPTY_FILTERS, type PlayerProfile } from "@/lib/types";
import { stateFromHometown, US_STATES } from "@/lib/usStates";

function adminFrom(request: Request) {
  const url = new URL(request.url);
  return isAdminPdga(url.searchParams.get("adminPdga"));
}

async function enrichPayload() {
  const enrich = getEnrichStatus();
  if (enrich.running) {
    if (enrich.state || !enrich.current) return enrich;
    const pdgaNumber = enrich.current.match(/#(\d+)\s*$/)?.[1] ?? "";
    const player = pdgaNumber ? await getBacklogPlayer(pdgaNumber) : null;
    return { ...enrich, state: stateFromHometown(player?.hometown ?? "") };
  }
  const saved = await readQuickLoadProgress(2025);
  if (saved.message && !saved.finishedAt) {
    return { ...enrich, message: `Load stopped. ${saved.message}` };
  }
  return enrich;
}

let searchStatusCache: { at: number; value: Awaited<ReturnType<typeof enrichPayload>> } | null = null;

async function searchEnrichPayload() {
  const current = getEnrichStatus();
  if (!current.running && current.message) return current;
  if (!current.running && searchStatusCache && Date.now() - searchStatusCache.at < 15000) {
    return searchStatusCache.value;
  }
  const value = await enrichPayload();
  if (!current.running) searchStatusCache = { at: Date.now(), value };
  return value;
}

export async function GET(request: Request) {
  const response = await getPlayers(request);
  if (adminFrom(request) || !response.ok) return response;
  const data = (await response.json()) as {
    players?: PlayerProfile[];
    enrich?: unknown;
    coverage?: Array<{ abbr: string; name: string; loaded: number }>;
  };
  delete data.enrich;
  if (data.players) {
    data.players = data.players
      .filter((player) => player.hasProfile || player.id.startsWith("pdga-"))
      .map((player) => ({
        ...player,
        contactEmail: "",
        paymentMethods: undefined,
      }));
  }
  if (data.coverage) {
    data.coverage = data.coverage.map(({ abbr, name, loaded }) => ({ abbr, name, loaded }));
  }
  return Response.json(data);
}

async function getPlayers(request: Request) {
  const url = new URL(request.url);
  const state = (url.searchParams.get("state") ?? "").toUpperCase();
  const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  if (query) {
    const sort = (url.searchParams.get("sort") ?? "ranking") as PlayerSort;
    if (adminSearchNeedle(query)) {
      const result = await searchAdminPlayers(
        state,
        query,
        {
          ...EMPTY_FILTERS,
          state,
          city: url.searchParams.get("city") ?? "",
          region: url.searchParams.get("region") ?? "",
          division: url.searchParams.get("division") ?? "",
          minTournaments: url.searchParams.get("minTournaments") ?? "",
        },
        sort,
      );
      return Response.json({ ...result, enrich: await searchEnrichPayload() });
    }
    const matched = await listBacklogPlayersForState(state, query);
    const ranks = await ranksForSearch(
      matched,
      {
        ...EMPTY_FILTERS,
        state,
        city: url.searchParams.get("city") ?? "",
          region: url.searchParams.get("region") ?? "",
        division: url.searchParams.get("division") ?? "",
        minTournaments: url.searchParams.get("minTournaments") ?? "",
      },
      sort === "rating" || sort === "followers" ? sort : "ranking",
    );
    return Response.json({ players: matched.map(backlogToProfile), ranks, enrich: await enrichPayload() });
  }
  if (state) {
    const players = (await listStatePlayers(state)).map((player) => {
      const profile = backlogToProfile(player);
      return { ...profile, ratingHistory: undefined };
    });
    return Response.json({ players, enrich: await enrichPayload() });
  }
  warmAdminPlayerSearch();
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
  return Response.json({
    players: [],
    playerCount: coverageRows.length,
    enrich: await enrichPayload(),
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
    quickLoadYear?: number;
    stopQuickLoad?: boolean;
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

  if (body.stopQuickLoad) {
    requestQuickLoadStop();
    return Response.json({ ok: true, enrich: getEnrichStatus() });
  }

  if (body.quickLoad || body.quickLoadYear) {
    const year = body.quickLoadYear === 2025 ? 2025 : 2026;
    const enrich = await startQuickLoad(year);
    return Response.json({ ok: true, enrich });
  }

  const enrich = await startBacklogEnrichment(Boolean(body.force), (body.state ?? "").toUpperCase());
  return Response.json({ ok: true, enrich });
}
