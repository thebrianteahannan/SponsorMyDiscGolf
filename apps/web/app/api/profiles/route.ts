import { activateClaim, ownerClaim, saveClaim } from "@/lib/claims";
import { backlogToProfile, getBacklogPlayer, publishProfile } from "@/lib/playerBacklog";
import { audit, isJunior, securityLock } from "@/lib/securityStore";
import { findPlayerByUserId, getAuthUser } from "@/lib/supabaseAuth";
import { EMPTY_PAYMENT_METHODS, type PlayerProfile } from "@/lib/types";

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

  try {
    return await securityLock(async () => {
      const row = await findPlayerByUserId(user.id);
      const stored = await ownerClaim(user.id);
      const claim = stored ? await activateClaim(stored) : null;
      const ownedNumber = row?.pdga_number ?? claim?.pdgaNumber;
      if (!ownedNumber || !claim) {
        return Response.json({ error: "Submit a player claim before saving a profile." }, { status: 403 });
      }
      if (profile.pdgaNumber.replace(/\D/g, "") !== ownedNumber) {
        return Response.json({ error: "Your PDGA number is locked. Request a change in Account security." }, { status: 403 });
      }
      if (claim.status === "frozen" || claim.status === "removed") {
        return Response.json({ error: "This profile is frozen. Contact the administrator to restore access." }, { status: 403 });
      }

      if (!row) {
        const next = {
          ...profile,
          id: user.id,
          pdgaNumber: ownedNumber,
          slug: claim.profile.slug,
          contactEmail: claim.email,
          paymentMethods: { ...EMPTY_PAYMENT_METHODS },
          featured: false,
          verified: false,
          isUserProfile: true,
          hasProfile: profile.hasProfile === true,
        };
        claim.profile = next;
        if (isJunior(profile)) claim.junior = true;
        await saveClaim(claim);
        return Response.json({ ok: true, slug: next.slug, profile: next });
      }

      const current = await getBacklogPlayer(ownedNumber);
      if (!current || current.userId !== user.id) {
        return Response.json({ error: "You do not own this profile." }, { status: 403 });
      }
      if (claim.status !== "approved") {
        return Response.json({ error: "You do not own this profile." }, { status: 403 });
      }

      if (isJunior(profile) && !claim.junior) {
        claim.junior = true;
        await saveClaim(claim);
        await audit(user.id, "Profile marked as junior player", ownedNumber);
      }

      const contactEmail = current.contactEmail || user.email || "";
      const requestedEmail = profile.contactEmail?.trim().toLowerCase() || "";
      if (requestedEmail && requestedEmail !== contactEmail.trim().toLowerCase()) {
        return Response.json({ error: "Your contact email is tied to your account. Request a change in Account security." }, { status: 403 });
      }

      const saved = await publishProfile(
        {
          ...profile,
          id: user.id,
          pdgaNumber: ownedNumber,
          slug: current.slug,
          contactEmail,
          paymentMethods: current.paymentMethods,
          isUserProfile: true,
          hasProfile: profile.hasProfile === true,
        },
        user.id,
      );
      if (!saved) return Response.json({ error: "Could not publish that profile." }, { status: 500 });
      return Response.json({ ok: true, slug: saved.slug, profile: { ...backlogToProfile(saved), id: user.id, contactEmail: saved.contactEmail || user.email || "" } });
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not publish that profile." }, { status: 400 });
  }
}
