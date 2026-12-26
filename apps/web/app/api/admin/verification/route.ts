import { activateClaim, detachPlayer, ownerClaim, patchPlayer, publishApprovedClaim, saveClaim } from "@/lib/claims";
import { checkPayment, loadPaymentCheckContext } from "@/lib/paymentChecks";
import { normalizePaymentMethods } from "@/lib/payments";
import { getBacklogPlayer } from "@/lib/playerBacklog";
import { requestAdmin } from "@/lib/securityAuth";
import { notify } from "@/lib/securityEmail";
import {
  isAdminUser,
  isJunior,
  audit,
  listRecords,
  readRecord,
  securityLock,
  writeRecord,
  type Audit,
  type Claim,
  type Report,
} from "@/lib/securityStore";
import { supabaseAuth, supabaseRest } from "@/lib/supabaseRest";

export async function GET(request: Request) {
  try {
    if (!(await requestAdmin(request))) return Response.json({ error: "Admin access is required." }, { status: 403 });
    const [claims, reports, logs, owned] = await Promise.all([
      listRecords<Claim>("claim"),
      listRecords<Report>("report"),
      listRecords<Audit>("audit", 200),
      supabaseRest<Array<{ pdga_number: string; user_id: string }>>("/rest/v1/players?user_id=not.is.null&select=pdga_number,user_id"),
    ]);
    for (const row of owned) {
      if (!claims.some((claim) => claim.userId === row.user_id)) {
        const legacy = await ownerClaim(row.user_id);
        if (legacy) claims.push(legacy);
      }
    }
    if (claims.some((claim) => (claim.status === "pending" || claim.status === "rejected") && !claim.recovery)) {
      await securityLock(async () => {
        for (let index = 0; index < claims.length; index++) {
          const claim = claims[index];
          if ((claim.status === "pending" || claim.status === "rejected") && !claim.recovery) {
            const latest = (await readRecord<Claim>("claim", claim.userId)) ?? claim;
            claims[index] = await activateClaim(latest);
          }
        }
      });
    }
    const context = claims.some((claim) => claim.pendingPayment) ? await loadPaymentCheckContext() : null;
    const result = await Promise.all(
      claims.map(async (claim) => {
        const player = await getBacklogPlayer(claim.pdgaNumber);
        const { cancelTokenHash: _cancel, ...safe } = claim;
        void _cancel;
        return {
          ...safe,
          currentPlayer: player
            ? {
                name: player.name,
                slug: player.slug,
                division: player.division,
                userId: player.userId || null,
                socials: player.socials ?? {},
                paymentMethods: player.paymentMethods ?? null,
              }
            : null,
          assessment: context && claim.pendingPayment ? await checkPayment(claim, player, context) : null,
        };
      }),
    );
    return Response.json({ claims: result, reports, logs }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not load verification requests." }, { status: 500 });
  }
}

async function resolveClaimDisputes(userId: string) {
  const reports = await listRecords<Report>("report");
  for (const report of reports) {
    if (report.kind === "dispute" && report.reporterId === userId && report.status === "open") {
      await writeRecord("report", report.id, { ...report, status: "resolved" });
    }
  }
}

async function revoke(claim: Claim, note: string) {
  claim.status = "removed";
  claim.pendingPayment = null;
  claim.pdgaChangeRequest = null;
  delete claim.cancelTokenHash;
  claim.reviewNote = note;
  await notify(claim, "Your access to this player profile was removed after an administrator review.");
  await saveClaim(claim);
  await supabaseAuth(`/admin/users/${encodeURIComponent(claim.userId)}`, {
    method: "PUT",
    body: JSON.stringify({ ban_duration: "876000h" }),
  });
}

export async function POST(request: Request) {
  try {
    const admin = await requestAdmin(request);
    if (!admin) return Response.json({ error: "Admin access is required." }, { status: 403 });
    const body = (await request.json()) as {
      action?: string;
      userId?: string;
      reportId?: string;
      note?: string;
      transfer?: boolean;
      requestedAt?: string;
    };
    const note = String(body.note ?? "").trim().slice(0, 1000);

    return await securityLock(async () => {
      if (body.action === "resolve-report") {
        const report = await readRecord<Report>("report", String(body.reportId ?? ""));
        if (!report) return Response.json({ error: "Report not found." }, { status: 404 });
        await writeRecord("report", report.id, { ...report, status: "resolved" });
        await audit(admin.id, "Report resolved", report.pdgaNumber, note || undefined);
        return Response.json({ ok: true });
      }

      const userId = String(body.userId ?? "");
      const claim = userId ? await ownerClaim(userId) : null;
      if (!claim) return Response.json({ error: "Claim not found." }, { status: 404 });
      const player = await getBacklogPlayer(claim.pdgaNumber);

      if (body.action === "approve-payment" || body.action === "reject-payment") {
        const pending = claim.pendingPayment;
        if (!pending) return Response.json({ error: "There is no payment change awaiting review." }, { status: 404 });
        if (!body.requestedAt || body.requestedAt !== pending.requestedAt) {
          return Response.json({ error: "The user changed these payment details. Reload and review the new request." }, { status: 409 });
        }
        const approve = body.action === "approve-payment";
        if (approve) {
          if (claim.status !== "approved" || player?.userId !== userId) {
            return Response.json({ error: "This account does not currently control an active player profile." }, { status: 409 });
          }
          const reports = await listRecords<Report>("report");
          if (reports.some((report) => report.status === "open" && report.kind === "dispute" && report.pdgaNumber === claim.pdgaNumber)) {
            return Response.json({ error: "Resolve the open ownership dispute before approving these payment methods." }, { status: 409 });
          }
          await patchPlayer(claim.pdgaNumber, { paymentMethods: normalizePaymentMethods(pending.methods) }, { expectedOwner: userId });
        }
        claim.paymentHistory = [
          { methods: pending.methods, at: new Date().toISOString(), outcome: approve ? "approved" as const : "rejected" as const, ...(note ? { note } : {}) },
          ...(claim.paymentHistory ?? []),
        ].slice(0, 30);
        claim.pendingPayment = null;
        delete claim.cancelTokenHash;
        claim.reviewNote = note;
        await notify(claim, approve
          ? "Your payment methods were approved and will appear on your public profile."
          : `Your payment method request was rejected.${note ? ` ${note}` : ""} You can submit different payment methods.`);
        await saveClaim(claim);
        await audit(admin.id, approve ? "Payment methods approved" : "Payment methods rejected", claim.pdgaNumber, note || undefined);
        return Response.json({ ok: true });
      }

      if (body.action === "approve") {
        if ((claim.status !== "pending" && claim.status !== "rejected") || !claim.recovery) {
          return Response.json({ error: "This account is not awaiting an ownership transfer." }, { status: 400 });
        }
        if (player?.userId && player.userId !== userId) {
          if (isAdminUser(player.userId)) {
            return Response.json({ error: "The administrator's profile cannot be transferred." }, { status: 400 });
          }
          if (!body.transfer) {
            return Response.json({ error: "This player already has an owner. Confirm the ownership transfer to continue." }, { status: 409 });
          }
          const previous = await ownerClaim(player.userId);
          await detachPlayer(claim.pdgaNumber);
          if (previous) await revoke(previous, "Ownership was transferred after an administrator review.");
          await audit(admin.id, "Previous owner removed", claim.pdgaNumber, `Previous user ${player.userId}`);
        }
        if (player?.userId !== userId) await publishApprovedClaim(claim);
        claim.status = "approved";
        claim.recovery = false;
        claim.reviewNote = note;
        await notify(claim, `You can now manage your profile for PDGA #${claim.pdgaNumber}.`);
        await saveClaim(claim);
        await resolveClaimDisputes(userId);
        await audit(admin.id, "Ownership transferred", claim.pdgaNumber, note || undefined);
        return Response.json({ ok: true });
      }

      if (body.action === "reject") {
        if (claim.status !== "pending") return Response.json({ error: "This ownership dispute is not awaiting review." }, { status: 400 });
        claim.status = "rejected";
        claim.reviewNote = note;
        await notify(claim, `Your ownership dispute was rejected.${note ? ` ${note}` : ""}`);
        await saveClaim(claim);
        await resolveClaimDisputes(userId);
        await audit(admin.id, "Ownership dispute rejected", claim.pdgaNumber, note || undefined);
        return Response.json({ ok: true });
      }

      if (body.action === "freeze") {
        if (claim.status !== "approved") return Response.json({ error: "Only an active profile can be frozen." }, { status: 400 });
        claim.status = "frozen";
        claim.pendingPayment = null;
        delete claim.cancelTokenHash;
        claim.reviewNote = note;
        await notify(claim, `Your profile was frozen by an administrator.${note ? ` ${note}` : ""}`);
        await saveClaim(claim);
        await audit(admin.id, "Profile frozen", claim.pdgaNumber, note || undefined);
        return Response.json({ ok: true });
      }

      if (body.action === "unfreeze") {
        if (claim.status !== "frozen") return Response.json({ error: "This profile is not frozen." }, { status: 400 });
        claim.status = "approved";
        claim.reviewNote = note;
        await notify(claim, "Your profile was restored by an administrator.");
        await saveClaim(claim);
        await audit(admin.id, "Profile restored", claim.pdgaNumber, note || undefined);
        return Response.json({ ok: true });
      }

      if (body.action === "remove") {
        if (isAdminUser(userId)) return Response.json({ error: "The administrator account cannot be removed." }, { status: 400 });
        if (player?.userId === userId) await detachPlayer(claim.pdgaNumber);
        await revoke(claim, note);
        await resolveClaimDisputes(userId);
        await audit(admin.id, "Ownership removed", claim.pdgaNumber, note || undefined);
        return Response.json({ ok: true });
      }

      if (body.action === "approve-pdga" || body.action === "reject-pdga") {
        const change = claim.pdgaChangeRequest;
        if (!change) return Response.json({ error: "There is no PDGA number change request." }, { status: 404 });
        if (body.action === "reject-pdga") {
          claim.pdgaChangeRequest = null;
          await notify(claim, `Your request to change PDGA numbers was rejected.${note ? ` ${note}` : ""}`);
          await saveClaim(claim);
          await audit(admin.id, "PDGA number change rejected", claim.pdgaNumber, note || undefined);
          return Response.json({ ok: true });
        }
        if (isAdminUser(userId)) return Response.json({ error: "The administrator's PDGA number cannot be changed here." }, { status: 400 });
        if (claim.status === "frozen" || claim.status === "removed") {
          return Response.json({ error: "This account cannot change PDGA numbers." }, { status: 400 });
        }
        const target = await getBacklogPlayer(change.pdgaNumber);
        if (target?.userId && target.userId !== userId) {
          return Response.json({ error: "The requested PDGA number is already claimed." }, { status: 409 });
        }
        const previous = claim.pdgaNumber;
        const owns = player?.userId === userId;
        if (owns) await detachPlayer(previous);
        claim.pdgaNumber = change.pdgaNumber;
        claim.pdgaChangeRequest = null;
        claim.pendingPayment = null;
        delete claim.cancelTokenHash;
        claim.profile = {
          ...claim.profile,
          pdgaNumber: change.pdgaNumber,
          slug: target?.slug || `player-${change.pdgaNumber}`,
          name: target?.name || claim.profile.name,
        };
        claim.knownSocials = Object.fromEntries(Object.entries(target?.socials ?? {}).filter(([, value]) => Boolean(value)));
        claim.knownEmail = target?.contactEmail;
        claim.knownName = target?.name;
        claim.knownHometown = target?.hometown;
        claim.knownPdga = Boolean(target);
        delete claim.previousPayments;
        claim.junior = Boolean(claim.junior || (target?.division && isJunior({ division: target.division })));
        await publishApprovedClaim(claim);
        claim.status = "approved";
        claim.recovery = false;
        await notify(claim, `Your PDGA number was changed to #${change.pdgaNumber}. Any new payment methods must be approved by an administrator.`);
        await saveClaim(claim);
        await audit(admin.id, "PDGA number changed", previous, `New PDGA ${change.pdgaNumber}`);
        return Response.json({ ok: true });
      }

      return Response.json({ error: "Unknown admin action." }, { status: 400 });
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not update verification." }, { status: 400 });
  }
}
