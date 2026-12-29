"use client";

import { useEffect, useState } from "react";
import { money, tournamentTotal, type DesiredTournament } from "@/lib/desiredTournaments";
import { securityInput, securityRequest } from "@/lib/securityClient";
import { getCurrentUser } from "@/lib/storage";
import { guestContactError, OFFER_TERMS_HINT, offerStatusLabel, type TournamentOffer } from "@/lib/tournamentOffers";
import type { PlayerProfile } from "@/lib/types";

function feeParams(event: DesiredTournament) {
  const pdga = event.id.match(/^pdga-(\d+)$/)?.[1];
  return pdga ? new URLSearchParams({ id: pdga }) : new URLSearchParams({ name: event.name, date: event.date });
}

export default function TournamentSponsorActions({
  player,
  event,
  onPaid,
}: {
  player: PlayerProfile;
  event: DesiredTournament;
  onPaid: () => void;
}) {
  const signedIn = Boolean(getCurrentUser());
  const [offers, setOffers] = useState<TournamentOffer[]>([]);
  const [mode, setMode] = useState<"pay" | "offer" | "">("");
  const [choosing, setChoosing] = useState(false);
  const remaining = Math.max(0, tournamentTotal(event) - event.funded);
  const [amount, setAmount] = useState(remaining || event.expenses.entry || 0);
  const [terms, setTerms] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pdgaUrl = /^pdga-\d+$/.test(event.id) ? `https://www.pdga.com/tour/event/${event.id.slice(5)}` : "";
  const [registrationUrl, setRegistrationUrl] = useState(pdgaUrl);
  const open = offers.find((offer) => offer.kind === "offer" && (offer.status === "pending" || offer.status === "accepted"));
  const paid = offers.find((offer) => offer.status === "paid");
  const smallButton = "inline-flex items-center rounded-full bg-neon px-3 py-1.5 text-xs font-semibold text-desk disabled:opacity-50";
  const smallSecondary = "inline-flex items-center rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-forest";

  useEffect(() => {
    let active = true;
    void fetch(`/api/tournaments/fee?${feeParams(event)}`)
      .then((response) => response.json() as Promise<{ registrationUrl?: string }>)
      .then((data) => { if (active && data.registrationUrl) setRegistrationUrl(data.registrationUrl); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [event]);

  useEffect(() => {
    if (!signedIn || !player.slug) return;
    let active = true;
    void securityRequest<{ offers: TournamentOffer[] }>(`/api/tournament-offers?slug=${encodeURIComponent(player.slug)}`)
      .then((data) => { if (active) setOffers(data.offers.filter((offer) => offer.tournamentId === event.id)); })
      .catch(() => { if (active) setOffers([]); });
    return () => { active = false; };
  }, [signedIn, player.slug, event.id]);

  async function submit(action: "pay" | "offer") {
    if (!signedIn && action === "offer") {
      const contactError = guestContactError(name.trim(), email.trim(), phone.trim());
      if (contactError) {
        setError(contactError);
        return;
      }
    }
    setBusy(true);
    setError("");
    try {
      const data = await securityRequest<{ offer: TournamentOffer }>("/api/tournament-offers", {
        action,
        slug: player.slug,
        tournamentId: event.id,
        amount: Number(amount),
        terms,
        offerId: action === "pay" ? open?.status === "accepted" ? open.id : "" : "",
        ...(!signedIn && action === "offer" ? { name, email, phone } : {}),
      });
      setOffers((current) => [data.offer, ...current.filter((offer) => offer.id !== data.offer.id)]);
      setMode("");
      setChoosing(false);
      if (action === "pay") onPaid();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 space-y-2">
      {paid ? <p className="text-sm font-semibold text-neon">You paid {money(paid.amount)} for this tournament.</p> : null}
      {open ? <p className="text-sm text-muted">Offer {money(open.amount)} · {offerStatusLabel(open.status)}</p> : null}
      {error && !mode ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}
      {!registrationUrl ? <p className="text-sm text-muted">No online registration page was found for this tournament.</p> : null}
      {!paid && !choosing ? (
        <button type="button" className={smallButton} onClick={() => { setChoosing(true); setError(""); }}>
          Pay For Them
        </button>
      ) : null}
      {!paid && choosing ? (
        <div className="flex flex-wrap gap-2">
          {registrationUrl && open?.status !== "pending" ? (
            <a href={registrationUrl} target="_blank" rel="noreferrer" className={smallButton} onClick={() => { setError(""); setMode("pay"); }}>
              Pay Registration
            </a>
          ) : (
            <button type="button" disabled className={smallButton}>Pay Registration</button>
          )}
          {!open ? (
            <button type="button" className={smallSecondary} onClick={() => { setMode("offer"); setError(""); setTerms((text) => text || OFFER_TERMS_HINT); }}>
              Send Sponsor Offer
            </button>
          ) : null}
        </div>
      ) : null}
      {open?.status === "pending" ? <p className="text-sm text-muted">Pay after the player accepts the offer, or wait for their answer.</p> : null}
      {mode ? (
        <div className="rounded-xl border border-line bg-card p-3">
          <p className="text-sm text-muted">
            {mode === "pay"
              ? "Registration opened in a new tab. Register this player and pay the entry fee there."
              : "The player can accept or decline this offer. After they accept, pay on the tournament registration page."}
          </p>
          {mode === "offer" ? (
            <>
              <label className="mt-2 block text-sm font-semibold">
                Amount
                <input className={securityInput} type="number" min="1" step="0.01" value={amount || ""} onChange={(e) => setAmount(Number(e.target.value))} />
              </label>
              <label className="mt-2 block text-sm font-semibold">
                Offer terms
                <textarea className={securityInput} rows={4} maxLength={2000} value={terms} onChange={(e) => setTerms(e.target.value)} />
              </label>
              {!signedIn ? (
                <>
                  <label className="mt-2 block text-sm font-semibold">
                    Your name
                    <input className={securityInput} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
                  </label>
                  <label className="mt-2 block text-sm font-semibold">
                    Email
                    <input className={securityInput} type="email" value={email} maxLength={120} onChange={(e) => setEmail(e.target.value)} />
                  </label>
                  <label className="mt-2 block text-sm font-semibold">
                    Phone number
                    <input className={securityInput} type="tel" value={phone} maxLength={40} onChange={(e) => setPhone(e.target.value)} />
                  </label>
                  <p className="mt-2 text-xs text-muted">Enter an email or a phone number so the player can contact you about this offer.</p>
                </>
              ) : null}
            </>
          ) : registrationUrl ? (
            <a href={registrationUrl} target="_blank" rel="noreferrer" className="mt-2 block text-sm font-semibold text-forest">Open registration again</a>
          ) : null}
          {error ? <p role="alert" className="mt-2 text-sm text-[#ff8f8f]">{error}</p> : null}
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={busy} className={smallButton} onClick={() => void submit(mode)}>
              {mode === "pay" ? "I paid the registration" : "Send Sponsor Offer"}
            </button>
            <button type="button" className="text-xs text-muted" onClick={() => { setMode(""); setChoosing(false); setError(""); }}>Cancel</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
