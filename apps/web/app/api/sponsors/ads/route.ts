import { randomUUID } from "node:crypto";
import { adIsLive, parseAd, publicAd, type AdPrices, type SponsorAccount, type SponsorAd } from "@/lib/game/ads";
import { isAdminUser, rateLimit, readRecord, recordId, requestIp, securityLock, writeRecord, type Claim } from "@/lib/securityStore";
import { getAuthUser } from "@/lib/supabaseAuth";
import { supabaseRest } from "@/lib/supabaseRest";

const noStore = { "Cache-Control": "private, no-store" };

async function authenticate(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return token ? getAuthUser(token) : null;
}

async function ownAds(userId: string) {
  const rows = await supabaseRest<Array<{ result: SponsorAd }>>(
    `/rest/v1/scraper_jobs?kind=eq.security-sponsor-ad&result->>userId=eq.${encodeURIComponent(userId)}&select=result&order=created_at.desc&limit=100`,
  );
  return rows.map((row) => row.result);
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    if (url.searchParams.get("public") === "1") {
      const rows = await supabaseRest<Array<{ result: SponsorAd }>>(
        "/rest/v1/scraper_jobs?kind=eq.security-sponsor-ad&result->>status=eq.approved&select=result&order=created_at.desc&limit=200",
      );
      return Response.json(
        { ads: rows.map((r) => r.result).filter((ad) => adIsLive(ad)).map(publicAd) },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const prices = (await readRecord<AdPrices>("sponsor-settings", "prices")) ?? {};
    const user = await authenticate(request);
    if (!user) return Response.json({ prices, sponsor: null, ads: [], signedIn: false }, { headers: noStore });
    const sponsor = await readRecord<SponsorAccount>("sponsor", user.id);
    return Response.json({
      prices,
      sponsor,
      ads: sponsor ? await ownAds(user.id) : [],
      signedIn: true,
      admin: isAdminUser(user.id),
    }, { headers: noStore });
  } catch {
    return Response.json({ error: "Could not load sponsor ads." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const text = await request.text();
    if (text.length > 400000) return Response.json({ error: "This ad is too large." }, { status: 413 });
    const body = JSON.parse(text) as Record<string, unknown>;
    if (!body || typeof body !== "object") throw new Error("Invalid ad request.");

    if (body.action === "impression" || body.action === "click") {
      if (!rateLimit(`ad-event:${requestIp(request)}`, 120, 60 * 1000)) return Response.json({ ok: true });
      const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter((id): id is string => typeof id === "string"))].slice(0, 20) : [];
      await securityLock(async () => {
        for (const id of ids) {
          const ad = await readRecord<SponsorAd>("sponsor-ad", id);
          if (!ad || !adIsLive(ad)) continue;
          if (body.action === "click") ad.clicks += 1;
          else ad.impressions += 1;
          await writeRecord("sponsor-ad", id, ad);
        }
      });
      return Response.json({ ok: true });
    }

    const user = await authenticate(request);
    if (!user) return Response.json({ error: "Log in to manage your ads." }, { status: 401 });
    return await securityLock(async () => {
      const sponsor = await readRecord<SponsorAccount>("sponsor", user.id);
      if (!sponsor) return Response.json({ error: "Create a sponsor profile first." }, { status: 403 });
      const claim = await readRecord<Claim>("claim", user.id);
      if (claim?.status === "frozen") return Response.json({ error: "This account is frozen." }, { status: 403 });
      const now = new Date().toISOString();
      const id = typeof body.id === "string" ? body.id : "";
      const existing = id ? await readRecord<SponsorAd>("sponsor-ad", id) : null;
      if (id && (!existing || existing.userId !== user.id)) {
        return Response.json({ error: "Ad not found." }, { status: 404 });
      }

      if (body.action === "submit") {
        const data = parseAd(body.ad);
        if (!existing && (await ownAds(user.id)).length >= 30) {
          throw new Error("You can have up to 30 ads. Delete an old ad to submit another.");
        }
        const prices = (await readRecord<AdPrices>("sponsor-settings", "prices")) ?? {};
        const monthly = prices[data.placement];
        const expired = Boolean(existing?.expiresAt && Date.parse(existing.expiresAt) <= Date.now());
        if (existing?.paid && !expired && (existing.placement !== data.placement || existing.days !== data.days)) {
          throw new Error("The placement and duration of a paid ad cannot be changed. Submit a new ad for a different placement.");
        }
        const samePackage = existing && !expired && existing.placement === data.placement && existing.days === data.days;
        const price = samePackage
          ? existing.price
          : typeof monthly === "number" ? Math.round(monthly * data.days / 30 * 100) / 100 : null;
        const ad: SponsorAd = {
          ...data,
          id: existing?.id ?? randomUUID(),
          userId: user.id,
          email: sponsor.email,
          price,
          paid: samePackage ? existing.paid : false,
          status: "pending",
          reviewNote: "",
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          expiresAt: expired ? undefined : existing?.expiresAt,
          impressions: existing?.impressions ?? 0,
          clicks: existing?.clicks ?? 0,
        };
        await writeRecord("sponsor-ad", ad.id, ad);
      } else if (existing && body.action === "delete") {
        await supabaseRest(`/rest/v1/scraper_jobs?id=eq.${recordId("sponsor-ad", existing.id)}&kind=eq.security-sponsor-ad`, { method: "DELETE" });
      } else if (existing && body.action === "pause") {
        if (existing.status !== "approved") throw new Error("Only an approved ad can be paused.");
        await writeRecord("sponsor-ad", existing.id, { ...existing, status: "paused", updatedAt: now });
      } else if (existing && body.action === "resume") {
        if (existing.status !== "paused") throw new Error("Only a paused ad can be resumed.");
        await writeRecord("sponsor-ad", existing.id, { ...existing, status: "approved", updatedAt: now });
      } else {
        throw new Error("Invalid ad request.");
      }
      return Response.json({ ads: await ownAds(user.id) }, { headers: noStore });
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not save the ad." }, { status: 400 });
  }
}
