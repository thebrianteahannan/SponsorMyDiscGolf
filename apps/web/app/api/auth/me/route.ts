import { accountUser } from "@/lib/claims";
import { getAuthUser } from "@/lib/supabaseAuth";

export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) return Response.json({ user: null });
  const user = await getAuthUser(token);
  if (!user) return Response.json({ user: null });
  return Response.json({ user: await accountUser(user.id, user.email) });
}
