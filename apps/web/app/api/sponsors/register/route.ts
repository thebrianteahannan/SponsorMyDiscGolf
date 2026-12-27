import { accountUser } from "@/lib/claims";
import type { SponsorAccount } from "@/lib/game/ads";
import { audit, rateLimit, readRecord, requestIp, securityLock, writeRecord, type Claim } from "@/lib/securityStore";
import { createAuthUser, getAuthUser, signInWithPassword } from "@/lib/supabaseAuth";
import { supabaseAuth } from "@/lib/supabaseRest";

export async function POST(request: Request) {
  try {
    const text = await request.text();
    if (text.length > 10000) return Response.json({ error: "The registration request is too large." }, { status: 413 });
    const body = JSON.parse(text) as Record<string, unknown>;
    const business = typeof body.business === "string" ? body.business.trim() : "";
    const contact = typeof body.contact === "string" ? body.contact.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!business || business.length > 60 || !contact || contact.length > 100) {
      return Response.json({ error: "Enter your business name and contact name." }, { status: 400 });
    }
    if (!rateLimit(`sponsor-register:${requestIp(request)}`, 10, 60 * 60 * 1000)) {
      return Response.json({ error: "Too many registration attempts. Try again later." }, { status: 429 });
    }
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    if (token) {
      const user = await getAuthUser(token);
      if (!user) return Response.json({ error: "Log in again to continue." }, { status: 401 });
      return await securityLock(async () => {
        const claim = await readRecord<Claim>("claim", user.id);
        if (claim?.status === "frozen") return Response.json({ error: "This account is frozen." }, { status: 403 });
        const existing = await readRecord<SponsorAccount>("sponsor", user.id);
        if (existing) return Response.json({ error: "This account already has a sponsor profile." }, { status: 409 });
        await writeRecord<SponsorAccount>("sponsor", user.id, {
          userId: user.id, email: user.email ?? "", business, contact, createdAt: new Date().toISOString(),
        });
        return Response.json({ ok: true });
      });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200 || password.length < 8) {
      return Response.json({ error: "Enter a valid email and a password of at least 8 characters." }, { status: 400 });
    }
    return await securityLock(async () => {
      const user = await createAuthUser(email, password);
      try {
        await writeRecord<SponsorAccount>("sponsor", user.id, {
          userId: user.id, email, business, contact, createdAt: new Date().toISOString(),
        });
        const session = await signInWithPassword(email, password);
        await audit(user.id, "Sponsor account created", "", business);
        return Response.json({ user: await accountUser(user.id, email), session });
      } catch (error) {
        await supabaseAuth(`/admin/users/${user.id}`, { method: "DELETE" }).catch(() => null);
        const { supabaseRest } = await import("@/lib/supabaseRest");
        const { recordId } = await import("@/lib/securityStore");
        await supabaseRest(`/rest/v1/scraper_jobs?id=eq.${recordId("sponsor", user.id)}&kind=eq.security-sponsor`, { method: "DELETE" }).catch(() => null);
        throw error;
      }
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not create the sponsor account." }, { status: 400 });
  }
}
