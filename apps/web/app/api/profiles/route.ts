import { backlogToProfile, publishProfile } from "@/lib/playerBacklog";
import { getAuthUser } from "@/lib/supabaseAuth";
import type { PlayerProfile } from "@/lib/types";

export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) return Response.json({ error: "Log in to save your profile." }, { status: 401 });
  const user = await getAuthUser(token);
  if (!user) return Response.json({ error: "Log in to save your profile." }, { status: 401 });

  const body = (await request.json()) as { profile?: PlayerProfile };
  const profile = body.profile;
  if (!profile?.name?.trim() || !profile.pdgaNumber?.replace(/\D/g, "")) {
    return Response.json({ error: "A name and PDGA number are required to publish a profile." }, { status: 400 });
  }

  const saved = await publishProfile(
    { ...profile, id: user.id, contactEmail: profile.contactEmail || user.email || "", isUserProfile: true, hasProfile: profile.hasProfile === true },
    user.id,
  );
  if (!saved) return Response.json({ error: "Could not publish that profile." }, { status: 500 });
  return Response.json({ ok: true, slug: saved.slug, profile: { ...backlogToProfile(saved), id: user.id, contactEmail: saved.contactEmail || user.email || "" } });
}
