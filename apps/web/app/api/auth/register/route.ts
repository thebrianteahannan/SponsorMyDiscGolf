import { getBacklogPlayer } from "@/lib/playerBacklog";
import { accountUser, networkHash, publishApprovedClaim, saveClaim } from "@/lib/claims";
import { normalizePaymentMethods } from "@/lib/payments";
import { isAdminUser, audit, isJunior, rateLimit, requestIp, securityLock, writeRecord, type Claim, type Report } from "@/lib/securityStore";
import { createAuthUser, signInWithPassword } from "@/lib/supabaseAuth";
import { supabaseAuth } from "@/lib/supabaseRest";
import { EMPTY_PAYMENT_METHODS, EMPTY_SOCIALS, PAYMENT_METHODS, type PlayerProfile } from "@/lib/types";

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 300000) return Response.json({ error: "The profile is too large." }, { status: 413 });
  let body: {
    email?: string;
    password?: string;
    profile?: PlayerProfile;
    recovery?: boolean;
    junior?: boolean;
    guardian?: { name?: string; email?: string };
  };
  try {
    body = JSON.parse(text);
  } catch {
    return Response.json({ error: "Invalid registration request." }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const profile = body.profile;
  const number = typeof profile?.pdgaNumber === "string" ? profile.pdgaNumber.replace(/\D/g, "") : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6 || !profile?.name?.trim() || !number) {
    return Response.json({ error: "Email, password, name, and PDGA number are required." }, { status: 400 });
  }
  if (!rateLimit(`register:${requestIp(request)}`, 5, 60 * 60 * 1000)) {
    return Response.json({ error: "Too many registration attempts. Try again later." }, { status: 429 });
  }

  try {
    return await securityLock(async () => {
      const current = await getBacklogPlayer(number);
      if (isAdminUser(current?.userId)) {
        return Response.json({ error: "This PDGA number is already claimed. Use Report impersonation if this is incorrect." }, { status: 409 });
      }
      if (current?.userId && !body.recovery) {
        return Response.json({ error: "This PDGA number is already claimed. If this is your profile, submit an ownership dispute." }, { status: 409 });
      }
      const junior = Boolean(body.junior || isJunior(profile) || (current?.division && isJunior({ division: current.division })));
      const guardian = {
        name: String(body.guardian?.name ?? "").trim().slice(0, 120),
        email: String(body.guardian?.email ?? "").trim().toLowerCase().slice(0, 200),
      };
      if (junior && (!guardian.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardian.email))) {
        return Response.json({ error: "Junior players need a parent or guardian's name and email." }, { status: 400 });
      }
      if (junior && email !== guardian.email) {
        return Response.json({ error: "Use the parent or guardian's email to create a junior player's account." }, { status: 400 });
      }

      const user = await createAuthUser(email, password);
      const now = new Date().toISOString();
      const claim: Claim = {
        userId: user.id,
        email,
        pdgaNumber: number,
        status: "pending",
        profile: {
          ...profile,
          id: user.id,
          pdgaNumber: number,
          contactEmail: email,
          paymentMethods: { ...EMPTY_PAYMENT_METHODS },
          featured: false,
          verified: false,
          isUserProfile: true,
          hasProfile: profile.hasProfile === true,
          socials: { ...EMPTY_SOCIALS, ...(profile.socials ?? {}) },
        },
        evidence: "",
        verificationCode: "",
        emailVerified: false,
        junior,
        ...(junior ? { guardian } : {}),
        recovery: Boolean(current?.userId),
        knownSocials: Object.fromEntries(Object.entries(current?.socials ?? {}).filter(([, value]) => Boolean(value))),
        ...(current?.contactEmail ? { knownEmail: current.contactEmail } : {}),
        ...(current ? { knownName: current.name, knownHometown: current.hometown, knownPdga: true } : { knownPdga: false }),
        ...(current?.paymentMethods && PAYMENT_METHODS.some((method) => current.paymentMethods?.[method])
          ? { previousPayments: normalizePaymentMethods(current.paymentMethods) }
          : {}),
        signupNetwork: networkHash(requestIp(request)),
        createdAt: now,
        updatedAt: now,
        notices: [],
      };
      try {
        const submitted = normalizePaymentMethods(profile.paymentMethods);
        if (!claim.recovery && PAYMENT_METHODS.some((method) => submitted[method])) {
          for (const method of PAYMENT_METHODS) {
            const value = submitted[method];
            if (value.length > 200 || (method !== "zelle" && value && !/^[A-Za-z0-9._-]+$/.test(value))) {
              throw new Error(`Enter valid ${method} payment details.`);
            }
          }
          claim.pendingPayment = { methods: submitted, requestedAt: now, network: claim.signupNetwork };
        }
        await saveClaim(claim);
        if (!claim.recovery) {
          await publishApprovedClaim(claim);
          claim.status = "approved";
          await saveClaim(claim);
        } else {
          const report: Report = {
            id: user.id,
            pdgaNumber: number,
            slug: current?.slug || "",
            reason: "Another account submitted an ownership dispute for this player.",
            contact: email,
            createdAt: now,
            status: "open",
            kind: "dispute",
            reporterId: user.id,
          };
          await writeRecord("report", report.id, report);
        }
      } catch (error) {
        const owner = await getBacklogPlayer(number);
        if (owner?.userId !== user.id) {
          await supabaseAuth(`/admin/users/${user.id}`, { method: "DELETE" }).catch(() => null);
          claim.status = "removed";
          claim.pendingPayment = null;
          await saveClaim(claim).catch(() => null);
        }
        throw error;
      }
      await audit(user.id, claim.recovery ? "Ownership dispute submitted" : "Account created", number);
      if (claim.pendingPayment) await audit(user.id, "Payment change requested", number);
      const session = await signInWithPassword(email, password);
      return Response.json({ user: await accountUser(user.id, email), session });
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not create that account." },
      { status: 400 },
    );
  }
}
