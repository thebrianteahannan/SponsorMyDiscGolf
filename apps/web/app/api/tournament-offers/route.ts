import { createHash, randomUUID } from "node:crypto";
import { EMPTY_PLAN, localToday, type TournamentPlanData } from "@/lib/desiredTournaments";
import { accountUser } from "@/lib/claims";
import type { SponsorAccount } from "@/lib/game/ads";
import { getBacklogBySlug } from "@/lib/playerBacklog";
import { rateLimit, readRecord, requestIp } from "@/lib/securityStore";
import { getAuthUser } from "@/lib/supabaseAuth";
import { supabaseRest } from "@/lib/supabaseRest";
import { guestContactError, guestOfferContact, offerContactLine, validAmount, type TournamentOffer } from "@/lib/tournamentOffers";

const KIND = "tournament-offer";
const PLAN = "tournament-plan";
const noStore = { "Cache-Control": "private, no-store" };

function planId(userId: string) {
  const hex = createHash("sha256").update(`smdg-tournament-plan-${userId}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function authUser(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return token ? getAuthUser(token) : null;
}

async function listOffers(): Promise<TournamentOffer[]> {
  const rows = await supabaseRest<Array<{ result: TournamentOffer | null }>>(
    `/rest/v1/scraper_jobs?kind=eq.${KIND}&select=result&order=created_at.desc&limit=500`,
  );
  return (rows ?? []).flatMap((row) => row.result ? [row.result] : []);
}

async function saveOffer(offer: TournamentOffer) {
  await supabaseRest("/rest/v1/scraper_jobs?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      id: offer.id,
      kind: KIND,
      status: "done",
      message: "",
      payload: {},
      result: offer,
      updated_at: offer.updatedAt,
      created_at: offer.createdAt,
    }),
  });
}

async function readPlan(userId: string) {
  const rows = await supabaseRest<Array<{ result: TournamentPlanData | null }>>(
    `/rest/v1/scraper_jobs?id=eq.${planId(userId)}&kind=eq.${PLAN}&select=result`,
  );
  return rows?.[0]?.result ?? EMPTY_PLAN;
}

async function addFunded(userId: string, tournamentId: string, amount: number) {
  const plan = await readPlan(userId);
  const next = {
    ...plan,
    tournaments: plan.tournaments.map((event) => event.id === tournamentId
      ? { ...event, funded: Math.round((event.funded + amount) * 100) / 100 }
      : event),
  };
  await supabaseRest(`/rest/v1/scraper_jobs?id=eq.${planId(userId)}&kind=eq.${PLAN}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({ result: next, updated_at: new Date().toISOString() }),
  });
}

async function notify(offer: TournamentOffer, message: string) {
  await supabaseRest("/rest/v1/inquiries", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify({
      id: randomUUID(),
      player_id: offer.playerUserId,
      player_slug: offer.playerSlug,
      player_name: offer.playerName,
      user_id: offer.playerUserId,
      name: offer.sponsorName,
      email: offer.contactEmail || "",
      organization: offer.sponsorName,
      offer_type: "registrationfees",
      message,
      created_at: offer.updatedAt,
    }),
  }).catch(() => undefined);
}

export async function GET(request: Request) {
  try {
    const user = await authUser(request);
    if (!user) return Response.json({ error: "Log in to see tournament offers." }, { status: 401 });
    const slug = new URL(request.url).searchParams.get("slug")?.trim() ?? "";
    const sponsor = await readRecord<SponsorAccount>("sponsor", user.id);
    const offers = await listOffers();
    if (slug) {
      return Response.json({ offers: offers.filter((offer) => offer.playerSlug === slug && offer.sponsorId === user.id) }, { headers: noStore });
    }
    if (sponsor) return Response.json({ offers: offers.filter((offer) => offer.sponsorId === user.id) }, { headers: noStore });
    return Response.json({ offers: offers.filter((offer) => offer.playerUserId === user.id) }, { headers: noStore });
  } catch {
    return Response.json({ error: "Could not load tournament offers." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await authUser(request);
    const body = (await request.json()) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "";
    const now = new Date().toISOString();
    const guestOffer = !user && action === "offer";
    if (!user && !guestOffer) return Response.json({ error: "Log in to continue." }, { status: 401 });

    if (action === "accept" || action === "decline") {
      if (!user) return Response.json({ error: "Log in to continue." }, { status: 401 });
      const id = typeof body.id === "string" ? body.id : "";
      const offer = (await listOffers()).find((item) => item.id === id);
      if (!offer || offer.playerUserId !== user.id) return Response.json({ error: "Offer not found." }, { status: 404 });
      if (offer.kind !== "offer" || offer.status !== "pending") {
        return Response.json({ error: "This offer is no longer waiting." }, { status: 400 });
      }
      const next: TournamentOffer = { ...offer, status: action === "accept" ? "accepted" : "declined", updatedAt: now };
      await saveOffer(next);
      return Response.json({ offer: next }, { headers: noStore });
    }

    const guest = guestOffer ? guestOfferContact(body.name, body.email, body.phone) : null;
    if (guest) {
      const contactError = guestContactError(guest.contactName, guest.contactEmail, guest.contactPhone);
      if (contactError) return Response.json({ error: contactError }, { status: 400 });
    }
    const sponsor = user ? await readRecord<SponsorAccount>("sponsor", user.id) : null;
    const account = user ? await accountUser(user.id, user.email) : null;
    const sponsorName = guest?.contactName || sponsor?.business || account?.profile.name || "Sponsor";
    const sponsorId = user?.id || `guest-${randomUUID()}`;
    if (!rateLimit(`tournament-offer-${sponsorId === user?.id ? user.id : "guest"}-${requestIp(request)}`, guest ? 8 : 30, 60 * 60 * 1000)) {
      return Response.json({ error: "Too many tournament offers. Try again later." }, { status: 429 });
    }

    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    const tournamentId = typeof body.tournamentId === "string" ? body.tournamentId : "";
    const terms = typeof body.terms === "string" ? body.terms.trim().slice(0, 2000) : "";
    if (!slug || !tournamentId) {
      return Response.json({ error: "Choose a tournament." }, { status: 400 });
    }
    if (action === "offer" && terms.length < 8) {
      return Response.json({ error: "Describe what the player will do for this offer." }, { status: 400 });
    }
    if (action !== "offer" && action !== "pay") return Response.json({ error: "Invalid tournament offer." }, { status: 400 });

    const player = await getBacklogBySlug(slug);
    if (!player?.userId || !player.hasProfile) return Response.json({ error: "This player cannot receive tournament offers." }, { status: 400 });
    if (user && player.userId === user.id) return Response.json({ error: "You cannot sponsor your own tournament." }, { status: 400 });

    const plan = await readPlan(player.userId);
    const event = plan.tournaments.find((item) => item.id === tournamentId);
    if (!event || (event.endDate || event.date) < localToday()) {
      return Response.json({ error: "That desired tournament is no longer listed." }, { status: 400 });
    }
    const rawAmount = typeof body.amount === "number" ? Math.round(body.amount * 100) / 100 : Number(body.amount);
    const amount = validAmount(rawAmount) ? rawAmount : (event.expenses.entry ?? 0);
    if (action === "offer" && !validAmount(amount)) {
      return Response.json({ error: "Enter the amount this offer will cover." }, { status: 400 });
    }

    const existing = user
      ? (await listOffers()).filter((offer) => offer.sponsorId === user.id && offer.playerSlug === slug && offer.tournamentId === tournamentId)
      : [];
    if (action === "offer" && existing.some((offer) => offer.kind === "offer" && (offer.status === "pending" || offer.status === "accepted"))) {
      return Response.json({ error: "You already have an open offer for this tournament." }, { status: 400 });
    }
    const offerId = typeof body.offerId === "string" ? body.offerId : "";
    const accepted = offerId ? existing.find((offer) => offer.id === offerId && offer.status === "accepted") : undefined;
    if (offerId && !accepted) return Response.json({ error: "That offer is not ready to pay." }, { status: 400 });
    if (action === "pay" && existing.some((offer) => offer.status === "paid" && (!offerId || offer.id === offerId))) {
      return Response.json({ error: "This tournament is already marked paid." }, { status: 400 });
    }

    const offer: TournamentOffer = accepted
      ? { ...accepted, amount, status: "paid", updatedAt: now }
      : {
          id: randomUUID(),
          sponsorId,
          sponsorName,
          ...(guest ? { contactName: guest.contactName, contactEmail: guest.contactEmail, contactPhone: guest.contactPhone } : {}),
          playerUserId: player.userId,
          playerSlug: player.slug,
          playerName: player.name,
          tournamentId: event.id,
          tournamentName: event.name,
          tournamentDate: event.date,
          amount,
          terms: action === "offer" ? terms : "",
          kind: action === "offer" ? "offer" : "pay",
          status: action === "offer" ? "pending" : "paid",
          createdAt: now,
          updatedAt: now,
        };
    await saveOffer(offer);
    if (offer.status === "paid" && amount > 0) await addFunded(player.userId, event.id, amount);
    const money = amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
    const contact = offerContactLine(offer);
    await notify(offer, action === "offer"
      ? `${sponsorName} offered ${money} for ${event.name} on ${event.date}. Terms: ${terms}${contact ? ` Contact: ${contact}` : ""}`
      : `${sponsorName} registered and paid for ${event.name} on ${event.date}.`);
    return Response.json({ offer }, { headers: noStore });
  } catch {
    return Response.json({ error: "Could not save the tournament offer." }, { status: 500 });
  }
}
