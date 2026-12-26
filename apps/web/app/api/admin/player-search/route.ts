import { requestAdmin } from "@/lib/securityAuth";
import { listBacklogPlayers } from "@/lib/playerBacklog";

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (!(await requestAdmin(request))) {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }

  const query = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
  if (query.length < 2) return Response.json({ players: [] });

  const players = (await listBacklogPlayers())
    .filter((player) => player.name.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 8)
    .map((player) => ({
      name: player.name,
      pdgaNumber: player.pdgaNumber,
      hometown: player.hometown,
    }));

  return Response.json({ players });
}
