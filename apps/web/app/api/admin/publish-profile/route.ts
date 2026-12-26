import { requestAdmin } from "@/lib/securityAuth";
import { backlogToProfile, publishProfile } from "@/lib/playerBacklog";
import type { PlayerProfile } from "@/lib/types";

export async function POST(request: Request) {
  const body = (await request.json()) as { adminPdga?: string; profile?: PlayerProfile };
  if (!(await requestAdmin(request))) {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }

  const profile = body.profile;
  if (!profile?.name?.trim() || !profile.pdgaNumber?.replace(/\D/g, "")) {
    return Response.json({ error: "A name and PDGA number are required." }, { status: 400 });
  }

  const saved = await publishProfile({
    ...profile,
    isUserProfile: true,
    hasProfile: true,
  });
  if (!saved) return Response.json({ error: "Could not add that player." }, { status: 500 });
  return Response.json({ ok: true, slug: saved.slug, profile: backlogToProfile(saved) });
}
