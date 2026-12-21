import { isAdminPdga } from "@/lib/admin";
import { enrichOnePlayer, getEnrichStatus, startBacklogEnrichment } from "@/lib/enrichBacklog";
import { backlogToProfile, listBacklogPlayers } from "@/lib/playerBacklog";

function adminFrom(request: Request) {
  const url = new URL(request.url);
  return isAdminPdga(url.searchParams.get("adminPdga"));
}

export async function GET(request: Request) {
  if (!adminFrom(request)) {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }
  const players = (await listBacklogPlayers()).map(backlogToProfile);
  return Response.json({ players, enrich: getEnrichStatus() });
}

export async function POST(request: Request) {
  const body = (await request.json()) as { adminPdga?: string; pdgaNumber?: string; force?: boolean };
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

  const enrich = await startBacklogEnrichment(Boolean(body.force));
  return Response.json({ ok: true, enrich });
}
