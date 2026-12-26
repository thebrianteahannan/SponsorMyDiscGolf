import { isAdminPdga } from "@/lib/admin";
import {
  backlogToProfile,
  getBacklogBySlug,
  getBacklogPlayer,
  listPublicPlayers,
} from "@/lib/playerBacklog";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug")?.trim() ?? "";
  const pdgaNumber = url.searchParams.get("pdgaNumber")?.replace(/\D/g, "") ?? "";
  const admin = isAdminPdga(url.searchParams.get("adminPdga"));

  if (slug && url.searchParams.get("taken") === "1") {
    const player = await getBacklogBySlug(slug);
    return Response.json({ taken: Boolean(player) });
  }

  if (slug) {
    const player = await getBacklogBySlug(slug);
    if (!player || (!player.hasProfile && !admin)) {
      return Response.json({ error: "Player not found." }, { status: 404 });
    }
    return Response.json({ player: backlogToProfile(player) });
  }

  if (pdgaNumber) {
    const player = await getBacklogPlayer(pdgaNumber);
    if (!player || (!player.hasProfile && !admin)) {
      return Response.json({ error: "Player not found." }, { status: 404 });
    }
    return Response.json({ player: backlogToProfile(player) });
  }

  const players = (await listPublicPlayers()).map(backlogToProfile);
  return Response.json({ players });
}
