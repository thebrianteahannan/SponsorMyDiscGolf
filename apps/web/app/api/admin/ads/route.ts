import { AD_PLACEMENTS, type AdPrices, type SponsorAd } from "@/lib/game/ads";
import { requestAdmin } from "@/lib/securityAuth";
import { audit, listRecords, readRecord, securityLock, writeRecord } from "@/lib/securityStore";

export async function GET(request: Request) {
  try {
    if (!(await requestAdmin(request))) return Response.json({ error: "Admin access is required." }, { status: 403 });
    const [ads, prices] = await Promise.all([
      listRecords<SponsorAd>("sponsor-ad"),
      readRecord<AdPrices>("sponsor-settings", "prices"),
    ]);
    return Response.json({ ads, prices: prices ?? {} }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Could not load ads." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requestAdmin(request);
    if (!admin) return Response.json({ error: "Admin access is required." }, { status: 403 });
    const body = await request.json() as Record<string, unknown>;
    return await securityLock(async () => {
      if (body.action === "prices") {
        const input = body.prices as Record<string, unknown> | undefined;
        if (!input || typeof input !== "object") throw new Error("Invalid prices.");
        const prices: AdPrices = {};
        for (const p of AD_PLACEMENTS) {
          const value = input[p.id];
          if (value === null || value === "" || value === undefined) {
            prices[p.id] = null;
          } else {
            const n = Number(value);
            if (!Number.isFinite(n) || n < 0 || n > 100000) throw new Error("Enter prices between $0 and $100,000.");
            prices[p.id] = Math.round(n * 100) / 100;
          }
        }
        await writeRecord("sponsor-settings", "prices", prices);
        return Response.json({ ok: true });
      }

      const ad = await readRecord<SponsorAd>("sponsor-ad", String(body.id ?? ""));
      if (!ad) return Response.json({ error: "Ad not found." }, { status: 404 });
      if (body.updatedAt !== ad.updatedAt) {
        return Response.json({ error: "This ad changed. Refresh the page and review it again." }, { status: 409 });
      }
      const now = new Date();
      const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
      if (body.action === "approve") {
        if (ad.price && !ad.paid) throw new Error("Mark this ad as paid before approving it.");
        ad.status = "approved";
        ad.reviewNote = note;
        if (!ad.expiresAt || Date.parse(ad.expiresAt) <= now.getTime()) {
          ad.expiresAt = new Date(now.getTime() + ad.days * 86400000).toISOString();
        }
      } else if (body.action === "reject" || body.action === "remove") {
        ad.status = "rejected";
        ad.reviewNote = note;
      } else if (body.action === "paid") {
        ad.paid = !ad.paid;
      } else if (body.action === "quote") {
        const n = Number(body.price);
        if (body.price === "" || body.price === null || !Number.isFinite(n) || n < 0 || n > 300000) {
          throw new Error("Enter a valid price.");
        }
        if (ad.paid) throw new Error("This ad has already been marked as paid.");
        ad.price = Math.round(n * 100) / 100;
        // A new price sends a live ad back for review until payment is recorded.
        if (ad.price > 0 && ad.status === "approved") ad.status = "pending";
      } else {
        throw new Error("Invalid action.");
      }
      ad.updatedAt = now.toISOString();
      await writeRecord("sponsor-ad", ad.id, ad);
      await audit(admin.id, `Sponsor ad ${String(body.action)}`, "", `${ad.business} (${ad.id})`);
      return Response.json({ ok: true });
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not update the ad." }, { status: 400 });
  }
}
