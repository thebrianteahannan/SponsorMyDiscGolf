import { createHash, randomBytes } from "node:crypto";
import { activateClaim, networkHash, ownerClaim, patchPlayer, saveClaim } from "@/lib/claims";
import { getBacklogPlayer } from "@/lib/playerBacklog";
import { normalizePaymentMethods } from "@/lib/payments";
import { bearer, rawAuthUser, userAuth, verifiedFactor, verifyTotp } from "@/lib/securityAuth";
import { emailConfigured, notify, siteUrl } from "@/lib/securityEmail";
import { isAdminUser, audit, listRecords, rateLimit, readRecord, requestIp, securityLock, type Claim, type Report } from "@/lib/securityStore";
import { getAuthUser, signInWithPassword } from "@/lib/supabaseAuth";
import { PAYMENT_METHODS, type PaymentMethods } from "@/lib/types";

const noStore = { "Cache-Control": "private, no-store" };

function failure(error: unknown, status = 400) {
  return Response.json({ error: error instanceof Error ? error.message : "Could not complete that request." }, { status });
}

export async function GET(request: Request) {
  try {
    const token = bearer(request);
    const user = token ? await getAuthUser(token) : null;
    if (!user) return Response.json({ error: "Log in to view account security." }, { status: 401 });
    return await securityLock(async () => {
      const stored = await ownerClaim(user.id);
      if (!stored) return Response.json({ error: "No player claim found." }, { status: 404 });
      const claim = await activateClaim(stored);
      if (!(await readRecord<Claim>("claim", user.id))) await saveClaim(claim);
      const auth = await rawAuthUser(token);
      const player = await getBacklogPlayer(claim.pdgaNumber);
      const owns = player?.userId === user.id;
      const reports = await listRecords<Report>("report");
      return Response.json(
        {
          status: claim.status,
          pdgaNumber: claim.pdgaNumber,
          reviewNote: claim.reviewNote || "",
          knownSocials: Object.entries(claim.knownSocials ?? {}).map(([network, url]) => ({ network, url })),
          junior: Boolean(claim.junior),
          recovery: Boolean(claim.recovery),
          pendingPayment: claim.pendingPayment ? { methods: claim.pendingPayment.methods, requestedAt: claim.pendingPayment.requestedAt } : null,
          paymentMethods: owns ? normalizePaymentMethods(player?.paymentMethods) : normalizePaymentMethods(),
          notices: claim.notices ?? [],
          pdgaChangeRequest: claim.pdgaChangeRequest ?? null,
          mfaEnabled: Boolean(verifiedFactor(auth)),
          isAdmin: isAdminUser(user.id),
          emailNotifications: emailConfigured(),
          disputed: owns && reports.some((r) => r.pdgaNumber === claim.pdgaNumber && r.kind === "dispute" && r.status === "open"),
          slug: owns ? player?.slug : "",
        },
        { headers: noStore },
      );
    });
  } catch (error) {
    return failure(error, 500);
  }
}

type Body = {
  action?: string;
  evidence?: string;
  password?: string;
  code?: string;
  factorId?: string;
  methods?: Partial<PaymentMethods>;
  pdgaNumber?: string;
  reason?: string;
  email?: string;
  guardianConfirmed?: boolean;
  guardian?: { name?: string; email?: string };
};

export async function POST(request: Request) {
  try {
    const token = bearer(request);
    const user = token ? await getAuthUser(token) : null;
    if (!user) return Response.json({ error: "Log in to continue." }, { status: 401 });
    const body = (await request.json()) as Body;
    if (!rateLimit(`security:${user.id}`, 40, 15 * 60 * 1000)) {
      return Response.json({ error: "Too many security requests. Try again later." }, { status: 429 });
    }

    return await securityLock(async () => {
      const stored = await ownerClaim(user.id);
      if (!stored) return Response.json({ error: "No player claim found." }, { status: 404 });
      const claim = await activateClaim(stored);
      const auth = await rawAuthUser(token);
      if (!auth) return Response.json({ error: "Log in to continue." }, { status: 401 });
      const factor = verifiedFactor(auth);

      async function reauthenticate(requireMfa: boolean) {
        if (!body.password || !user?.email) throw new Error("Enter your current password.");
        if (!rateLimit(`reauth:${user.id}`, 10, 15 * 60 * 1000)) throw new Error("Too many attempts. Try again later.");
        let fresh;
        try {
          fresh = await signInWithPassword(user.email, body.password);
        } catch {
          throw new Error("Your password is incorrect.");
        }
        if (fresh.user?.id !== user.id || !fresh.access_token) throw new Error("Your password is incorrect.");
        if (requireMfa && !factor) throw new Error("Set up two-factor authentication first.");
        if (factor) {
          if (!body.code?.trim()) throw new Error("Enter your authenticator code.");
          try {
            await verifyTotp(fresh.access_token, factor.id, body.code.trim());
          } catch {
            throw new Error("The authenticator code is incorrect.");
          }
        }
      }

      if (body.action === "cancel-payment") {
        claim.pendingPayment = null;
        delete claim.cancelTokenHash;
        await notify(claim, "The pending payment change was canceled.");
        await saveClaim(claim);
        await audit(user.id, "Payment change canceled", claim.pdgaNumber);
        return Response.json({ ok: true });
      }

      if (body.action === "freeze") {
        if (claim.status !== "approved") return Response.json({ error: "Only an active profile can be frozen." }, { status: 400 });
        claim.status = "frozen";
        claim.pendingPayment = null;
        delete claim.cancelTokenHash;
        await notify(claim, "Your profile was frozen. Payment methods are hidden until an administrator restores it.");
        await saveClaim(claim);
        await audit(user.id, "Profile frozen by owner", claim.pdgaNumber);
        return Response.json({ ok: true });
      }

      if (claim.status === "frozen" || claim.status === "removed") {
        return Response.json({ error: "This account is frozen. An administrator must restore it." }, { status: 403 });
      }

      if (body.action === "enroll") {
        if (factor) return Response.json({ error: "Two-factor authentication is already enabled." }, { status: 400 });
        await reauthenticate(false);
        for (const existing of auth.factors ?? []) {
          if (existing.status !== "verified") {
            await userAuth(token, `/factors/${encodeURIComponent(existing.id)}`, { method: "DELETE" });
          }
        }
        const enrolled = await userAuth<{ id: string; totp: { qr_code: string; secret: string } }>(token, "/factors", {
          method: "POST",
          body: JSON.stringify({ factor_type: "totp", friendly_name: "Authenticator", issuer: "Sponsor My Disc Golf" }),
        });
        return Response.json({ factorId: enrolled.id, qrCode: enrolled.totp.qr_code, secret: enrolled.totp.secret }, { headers: noStore });
      }

      if (body.action === "confirm-mfa") {
        const pending = auth.factors?.find((item) => item.id === body.factorId && item.status !== "verified");
        if (!pending) return Response.json({ error: "Start two-factor authentication setup again." }, { status: 400 });
        const session = await verifyTotp(token, pending.id, String(body.code ?? "").trim());
        await notify(claim, "Two-factor authentication was enabled on your account.");
        await saveClaim(claim);
        await audit(user.id, "Two-factor authentication enabled", claim.pdgaNumber);
        return Response.json({ ok: true, accessToken: session.access_token }, { headers: noStore });
      }

      if (body.action === "payment") {
        const player = await getBacklogPlayer(claim.pdgaNumber);
        if (claim.status !== "approved" || player?.userId !== user.id) {
          return Response.json({ error: "You do not own this profile." }, { status: 403 });
        }
        const input: Partial<PaymentMethods> = {};
        for (const method of PAYMENT_METHODS) {
          const value = body.methods?.[method] ?? "";
          if (typeof value !== "string" || value.length > 200) {
            return Response.json({ error: "Enter valid payment details." }, { status: 400 });
          }
          input[method] = value.trim();
        }
        const methods = normalizePaymentMethods(input);
        for (const method of ["venmo", "paypal", "cashapp"] as const) {
          if (methods[method] && !/^[A-Za-z0-9._-]+$/.test(methods[method])) {
            return Response.json({ error: `Enter a valid ${method} username.` }, { status: 400 });
          }
        }
        if (methods.zelle && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(methods.zelle)) {
          const digits = methods.zelle.replace(/\D/g, "");
          if (!/^[+\d\s().-]+$/.test(methods.zelle) || !(digits.length === 10 || (digits.length === 11 && digits.startsWith("1")))) {
            return Response.json({ error: "Enter a valid Zelle email or phone number." }, { status: 400 });
          }
        }
        const current = normalizePaymentMethods(player.paymentMethods);
        if (JSON.stringify(current) === JSON.stringify(methods)) {
          if (claim.pendingPayment) {
            claim.pendingPayment = null;
            delete claim.cancelTokenHash;
            await saveClaim(claim);
            await audit(user.id, "Payment change canceled", claim.pdgaNumber);
            return Response.json({ ok: true });
          }
          return Response.json({ error: "These payment methods are already active." }, { status: 400 });
        }

        if (PAYMENT_METHODS.every((method) => !methods[method] || methods[method] === current[method])) {
          await patchPlayer(claim.pdgaNumber, { paymentMethods: methods }, { expectedOwner: user.id });
          claim.pendingPayment = null;
          delete claim.cancelTokenHash;
          await notify(claim, "The selected payment methods were removed from your profile.");
          await saveClaim(claim);
          await audit(user.id, "Payment methods removed", claim.pdgaNumber);
          return Response.json({ ok: true });
        }

        const cancelToken = randomBytes(32).toString("hex");
        const now = new Date().toISOString();
        claim.pendingPayment = { methods, requestedAt: now, network: networkHash(requestIp(request)) };
        claim.cancelTokenHash = createHash("sha256").update(cancelToken).digest("hex");
        const link = `${siteUrl(request)}/security-action?user=${encodeURIComponent(user.id)}&token=${cancelToken}`;
        const sent = await notify(
          claim,
          "A payment change was requested. It will remain hidden until an administrator approves it. If you did not request this, cancel it and freeze your profile.",
          `Cancel this change or freeze your profile: ${link}`,
        );
        await saveClaim(claim);
        await audit(user.id, "Payment change requested", claim.pdgaNumber);
        return Response.json({ ok: true, pendingPayment: { methods, requestedAt: now }, emailSent: sent });
      }

      if (body.action === "request-pdga") {
        const number = String(body.pdgaNumber ?? "").replace(/\D/g, "");
        const reason = String(body.reason ?? "").trim().slice(0, 1000);
        if (!number || number === claim.pdgaNumber || reason.length < 10) {
          return Response.json({ error: "Enter a different PDGA number and explain the requested change." }, { status: 400 });
        }
        await reauthenticate(false);
        claim.pdgaChangeRequest = { pdgaNumber: number, reason };
        await saveClaim(claim);
        await audit(user.id, "PDGA number change requested", claim.pdgaNumber, `Requested PDGA ${number}`);
        return Response.json({ ok: true });
      }

      if (body.action === "contact-email") {
        const email = String(body.email ?? "").trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
          return Response.json({ error: "Enter a valid contact email." }, { status: 400 });
        }
        const player = await getBacklogPlayer(claim.pdgaNumber);
        if (claim.status !== "approved" || player?.userId !== user.id) {
          return Response.json({ error: "You do not own this profile." }, { status: 403 });
        }
        await reauthenticate(Boolean(factor));
        await patchPlayer(claim.pdgaNumber, { contactEmail: email }, { expectedOwner: user.id });
        await notify(claim, `Your public contact email was changed to ${email}. Your login email remains unchanged.`);
        await saveClaim(claim);
        await audit(user.id, "Contact email changed", claim.pdgaNumber);
        return Response.json({ ok: true });
      }

      return Response.json({ error: "Unknown security action." }, { status: 400 });
    });
  } catch (error) {
    return failure(error);
  }
}
