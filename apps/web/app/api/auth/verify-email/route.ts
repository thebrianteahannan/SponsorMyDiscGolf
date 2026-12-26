import { accountUser, saveClaim } from "@/lib/claims";
import { bearer, rawAuthUser, userAuth, verifiedFactor, type SecurityUser } from "@/lib/securityAuth";
import { siteUrl } from "@/lib/securityEmail";
import { audit, rateLimit, readRecord, requestIp, securityLock, writeRecord, type Claim, type Report } from "@/lib/securityStore";
import { supabaseAuth } from "@/lib/supabaseRest";

type Session = { access_token?: string; user?: SecurityUser };

export async function POST(request: Request) {
  const body = (await request.json()) as { action?: string; email?: string; code?: string; tokenHash?: string };
  if (!rateLimit(`verify-email:${requestIp(request)}`, 30, 15 * 60 * 1000)) {
    return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  }
  const email = String(body.email ?? "").trim().toLowerCase();
  try {
    if (body.action === "resend") {
      if (!email) return Response.json({ error: "Enter your email address." }, { status: 400 });
      if (!rateLimit(`resend:${email}`, 3, 15 * 60 * 1000)) {
        return Response.json({ error: "Wait a few minutes before requesting another email." }, { status: 429 });
      }
      try {
        await userAuth("", `/resend?redirect_to=${encodeURIComponent(`${siteUrl(request)}/verify-email`)}`, {
          method: "POST",
          body: JSON.stringify({ type: "signup", email }),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (/rate|limit|seconds/i.test(message)) {
          return Response.json({ error: "Wait a few minutes before requesting another email." }, { status: 429 });
        }
        return Response.json({ error: "Could not send the confirmation email. Try again later." }, { status: 400 });
      }
      return Response.json({ ok: true });
    }

    let token = bearer(request);
    if (body.tokenHash || body.code) {
      const code = String(body.code ?? "").trim();
      const session = await userAuth<Session>("", "/verify", {
        method: "POST",
        body: JSON.stringify(
          body.tokenHash
            ? { type: "signup", token_hash: body.tokenHash }
            : { type: "signup", email, token: code },
        ),
      });
      token = session.access_token ?? "";
    }
    const user = await rawAuthUser(token);
    if (!user) return Response.json({ error: "This confirmation link is invalid or expired." }, { status: 400 });
    const stored = await supabaseAuth<SecurityUser>(`/admin/users/${encodeURIComponent(user.id)}`);
    if (!stored.email_confirmed_at) {
      return Response.json({ error: "Your email has not been confirmed yet." }, { status: 400 });
    }

    return await securityLock(async () => {
      const claim = await readRecord<Claim>("claim", user.id);
      if (!claim || claim.status === "removed") {
        return Response.json({ error: "No pending account was found for this email." }, { status: 400 });
      }
      if (!claim.emailVerified) {
        claim.emailVerified = true;
        await saveClaim(claim);
        await audit(user.id, "Email confirmed", claim.pdgaNumber);
        if (claim.recovery) {
          const report: Report = {
            id: claim.userId,
            pdgaNumber: claim.pdgaNumber,
            slug: claim.profile.slug || "",
            reason: "Another account submitted an ownership dispute for this player.",
            contact: claim.email,
            createdAt: new Date().toISOString(),
            status: "open",
            kind: "dispute",
            reporterId: claim.userId,
          };
          await writeRecord("report", report.id, report);
        }
      }
      if (verifiedFactor(user)) return Response.json({ ok: true, loginRequired: true });
      return Response.json({
        ok: true,
        user: await accountUser(user.id, user.email),
        session: { access_token: token },
      });
    });
  } catch {
    return Response.json({ error: "The confirmation code or link is invalid or expired." }, { status: 400 });
  }
}
