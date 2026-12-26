import { getAuthUser } from "@/lib/supabaseAuth";
import { supabaseRest } from "@/lib/supabaseRest";
import type { ContactInquiry } from "@/lib/types";

export async function POST(request: Request) {
  const inquiry = (await request.json()) as ContactInquiry;
  if (!inquiry?.playerSlug || !inquiry.name?.trim() || !inquiry.email?.trim() || !inquiry.message?.trim()) {
    return Response.json({ error: "Name, email, and a message are required." }, { status: 400 });
  }

  const players = await supabaseRest<Array<{ user_id: string | null }>>(
    `/rest/v1/players?slug=eq.${encodeURIComponent(inquiry.playerSlug)}&select=user_id`,
  );
  await supabaseRest("/rest/v1/inquiries", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      id: inquiry.id,
      player_id: inquiry.playerId,
      player_slug: inquiry.playerSlug,
      player_name: inquiry.playerName,
      user_id: players[0]?.user_id ?? null,
      name: inquiry.name,
      email: inquiry.email,
      organization: inquiry.organization ?? "",
      offer_type: inquiry.offerType ?? "general",
      message: inquiry.message,
      created_at: inquiry.createdAt,
    }),
  });
  return Response.json({ ok: true });
}

export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) return Response.json({ error: "Log in to read messages." }, { status: 401 });
  const user = await getAuthUser(token);
  if (!user) return Response.json({ error: "Log in to read messages." }, { status: 401 });

  const rows = await supabaseRest<Array<Record<string, string>>>(
    `/rest/v1/inquiries?user_id=eq.${encodeURIComponent(user.id)}&select=*&order=created_at.desc`,
  );
  const inquiries: ContactInquiry[] = rows.map((row) => ({
    id: row.id,
    playerId: row.player_id,
    playerSlug: row.player_slug,
    playerName: row.player_name,
    name: row.name,
    email: row.email,
    organization: row.organization,
    offerType: row.offer_type as ContactInquiry["offerType"],
    message: row.message,
    createdAt: row.created_at,
  }));
  return Response.json({ inquiries });
}
