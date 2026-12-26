import { createHash, timingSafeEqual } from "node:crypto";
import { saveClaim } from "@/lib/claims";
import { notify } from "@/lib/securityEmail";
import { audit, rateLimit, readRecord, requestIp, securityLock, type Claim } from "@/lib/securityStore";

export async function POST(request: Request) {
  try {
    if (!rateLimit(`cancel:${requestIp(request)}`, 20, 15 * 60 * 1000)) {
      return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });
    }
    const body = (await request.json()) as { user?: string; token?: string; freeze?: boolean };
    return await securityLock(async () => {
      const claim = body.user ? await readRecord<Claim>("claim", body.user) : null;
      const actual = Buffer.from(createHash("sha256").update(String(body.token ?? "")).digest("hex"));
      const expected = Buffer.from(claim?.cancelTokenHash ?? "");
      if (!claim || !body.token || actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
        return Response.json({ error: "This link is invalid or has already been used." }, { status: 400 });
      }
      claim.pendingPayment = null;
      delete claim.cancelTokenHash;
      if (body.freeze && claim.status === "approved") claim.status = "frozen";
      await notify(claim, body.freeze ? "The payment change was canceled and your profile was frozen." : "The pending payment change was canceled.");
      await saveClaim(claim);
      await audit(claim.userId, body.freeze ? "Payment canceled and profile frozen by email" : "Payment canceled by email", claim.pdgaNumber);
      return Response.json({ ok: true });
    });
  } catch {
    return Response.json({ error: "Could not cancel the payment change." }, { status: 500 });
  }
}
