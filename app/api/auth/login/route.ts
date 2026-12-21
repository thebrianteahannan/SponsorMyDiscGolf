import { backlogToProfile, findProfileEmailByPdga, getBacklogPlayer } from "@/lib/playerBacklog";
import { findPlayerByUserId, signInWithPassword } from "@/lib/supabaseAuth";

export async function POST(request: Request) {
  const body = (await request.json()) as { login?: string; password?: string };
  const login = body.login?.trim() ?? "";
  const password = body.password ?? "";
  if (!login || !password) {
    return Response.json({ error: "Email or PDGA number and password are required." }, { status: 400 });
  }

  const email = login.includes("@")
    ? login.toLowerCase()
    : (await findProfileEmailByPdga(login.replace(/\D/g, ""))) ?? "";
  if (!email) {
    return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
  }

  try {
    const session = await signInWithPassword(email, password);
    if (!session.user || !session.access_token) {
      return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    const row = await findPlayerByUserId(session.user.id);
    if (!row) {
      return Response.json({ error: "No profile is saved for that account." }, { status: 404 });
    }
    const player = await getBacklogPlayer(row.pdga_number);
    return Response.json({
      user: {
        id: session.user.id,
        email: session.user.email,
        profile: player
          ? { ...backlogToProfile(player), id: session.user.id, contactEmail: player.contactEmail ?? email }
          : { id: session.user.id, contactEmail: email },
      },
      session,
    });
  } catch {
    return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
  }
}
