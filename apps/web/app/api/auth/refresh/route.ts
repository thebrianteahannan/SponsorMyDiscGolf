import { accountUser } from "@/lib/claims";
import { refreshAuthSession } from "@/lib/supabaseAuth";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { refresh_token?: string };
    const refreshToken = body.refresh_token?.trim() ?? "";
    if (!refreshToken) return Response.json({ user: null }, { status: 401 });
    const session = await refreshAuthSession(refreshToken);
    if (!session?.access_token || !session.user) return Response.json({ user: null }, { status: 401 });
    const user = await accountUser(session.user.id, session.user.email);
    if (!user) return Response.json({ user: null }, { status: 401 });
    return Response.json({
      user,
      session: { access_token: session.access_token, refresh_token: session.refresh_token || refreshToken },
    });
  } catch {
    return Response.json({ error: "Could not refresh the login." }, { status: 503 });
  }
}
