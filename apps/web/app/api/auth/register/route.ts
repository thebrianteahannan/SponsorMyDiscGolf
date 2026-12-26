import { publishProfile } from "@/lib/playerBacklog";
import { createAuthUser, signInWithPassword } from "@/lib/supabaseAuth";
import type { PlayerProfile } from "@/lib/types";

export async function POST(request: Request) {
  const body = (await request.json()) as { email?: string; password?: string; profile?: PlayerProfile };
  const email = body.email?.trim().toLowerCase() ?? "";
  const password = body.password ?? "";
  const profile = body.profile;
  if (!email.includes("@") || password.length < 6 || !profile?.name?.trim()) {
    return Response.json({ error: "Email, password, and profile details are required." }, { status: 400 });
  }

  try {
    const user = await createAuthUser(email, password);
    const saved = await publishProfile(
      { ...profile, id: user.id, contactEmail: email, isUserProfile: true, hasProfile: profile.hasProfile === true },
      user.id,
    );
    if (!saved) {
      return Response.json({ error: "Account created, but the profile could not be saved." }, { status: 500 });
    }
    const session = await signInWithPassword(email, password);
    return Response.json({
      user: { id: user.id, email, profile: { ...profile, id: user.id, contactEmail: email } },
      session,
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not create that account." },
      { status: 400 },
    );
  }
}
