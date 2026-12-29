"use client";

import { useEffect, useState } from "react";
import { money } from "@/lib/desiredTournaments";
import { securityButton, securityRequest, securitySecondary } from "@/lib/securityClient";
import { offerContactLine, offerStatusLabel, type TournamentOffer } from "@/lib/tournamentOffers";

export default function TournamentOfferInbox({ onChange }: { onChange?: () => void }) {
  const [offers, setOffers] = useState<TournamentOffer[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    let active = true;
    void securityRequest<{ offers: TournamentOffer[] }>("/api/tournament-offers")
      .then((data) => { if (active) setOffers(data.offers); })
      .catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : "Could not load offers."); });
    return () => { active = false; };
  }, []);

  async function respond(id: string, action: "accept" | "decline") {
    setBusy(id);
    setError("");
    try {
      const data = await securityRequest<{ offer: TournamentOffer }>("/api/tournament-offers", { action, id });
      setOffers((current) => current.map((offer) => offer.id === id ? data.offer : offer));
      onChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update that offer.");
    } finally {
      setBusy("");
    }
  }

  const visible = offers.filter((offer) => offer.kind === "offer" || offer.status === "paid");
  if (!visible.length && !error) return null;

  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-2xl text-forest-dark">Tournament offers</h2>
      <p className="mt-1 text-sm text-muted">Sponsors can pay for a desired tournament, or send an offer for you to accept.</p>
      {error ? <p role="alert" className="mt-3 text-sm text-[#ff8f8f]">{error}</p> : null}
      <ul className="mt-4 space-y-3">
        {visible.map((offer) => (
          <li key={offer.id} className="rounded-xl bg-inset px-4 py-3">
            <p className="font-semibold">{offer.sponsorName} · {money(offer.amount)}</p>
            <p className="text-sm text-muted">{offer.tournamentName} · {offer.tournamentDate} · {offerStatusLabel(offer.status)}</p>
            {offer.terms ? <p className="mt-2 whitespace-pre-wrap text-sm">{offer.terms}</p> : null}
            {offerContactLine(offer) ? <p className="mt-2 text-sm">Contact: {offerContactLine(offer)}</p> : null}
            {offer.status === "pending" ? (
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={busy === offer.id} className={securityButton} onClick={() => void respond(offer.id, "accept")}>Accept</button>
                <button type="button" disabled={busy === offer.id} className={securitySecondary} onClick={() => void respond(offer.id, "decline")}>Decline</button>
              </div>
            ) : null}
            {offer.status === "accepted" ? <p className="mt-2 text-sm text-muted">Complete the terms. The sponsor can pay after that.</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
