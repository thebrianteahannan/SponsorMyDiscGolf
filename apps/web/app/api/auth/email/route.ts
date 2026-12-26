import { findPlayerByEmail } from "@/lib/supabaseAuth";

export async function GET(request: Request) {
  const email = new URL(request.url).searchParams.get("email")?.trim().toLowerCase() ?? "";
  if (!email) return Response.json({ taken: false });
  const player = await findPlayerByEmail(email);
  return Response.json({ taken: Boolean(player) });
}
