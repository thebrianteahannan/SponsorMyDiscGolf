import { backlogToProfile, getBacklogPlayer } from "@/lib/playerBacklog";
import { findPlayerByUserId, getAuthUser } from "@/lib/supabaseAuth";

export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) return Response.json({ user: null });
  const user = await getAuthUser(token);
  if (!user) return Response.json({ user: null });
  const row = await findPlayerByUserId(user.id);
  if (!row) return Response.json({ user: null });
  const player = await getBacklogPlayer(row.pdga_number);
  return Response.json({
    user: {
      id: user.id,
      email: user.email,
      profile: player ? { ...backlogToProfile(player), id: user.id, contactEmail: player.contactEmail || user.email || "" } : row.data,
    },
  });
}
