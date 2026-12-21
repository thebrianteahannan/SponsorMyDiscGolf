import { publishProfile } from "@/lib/playerBacklog";
import type { PlayerProfile } from "@/lib/types";

export async function POST(request: Request) {
  const body = (await request.json()) as { profile?: PlayerProfile };
  const profile = body.profile;
  if (!profile?.name?.trim() || !profile.pdgaNumber?.replace(/\D/g, "")) {
    return Response.json({ error: "A name and PDGA number are required to publish a profile." }, { status: 400 });
  }

  const saved = await publishProfile({ ...profile, isUserProfile: true, hasProfile: true });
  if (!saved) {
    return Response.json({ error: "Could not publish that profile." }, { status: 500 });
  }
  return Response.json({ ok: true, slug: saved.slug ?? profile.slug });
}
