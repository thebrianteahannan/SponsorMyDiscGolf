"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { money } from "@/lib/desiredTournaments";
import { securityCard, securityRequest } from "@/lib/securityClient";
import { offerStatusLabel, type TournamentOffer } from "@/lib/tournamentOffers";

export default function SponsorOfferList() {
  const [offers, setOffers] = useState<TournamentOffer[]>([]);

  useEffect(() => {
    let active = true;
    void securityRequest<{ offers: TournamentOffer[] }>("/api/tournament-offers")
      .then((data) => { if (active) setOffers(data.offers); })
      .catch(() => { if (active) setOffers([]); });
    return () => { active = false; };
  }, []);

  return (
    <section className="space-y-3">
      <h2 className="font-display text-2xl">Tournament offers</h2>
      <p className="text-sm text-muted">
        Open a player profile, go to their desired tournaments, and pay or send an offer.
        {" "}<Link href="/players" className="font-semibold text-forest">Find players</Link>
      </p>
      {!offers.length ? <p className="text-sm text-muted">No tournament payments or offers yet.</p> : null}
      <ul className="space-y-3">
        {offers.map((offer) => (
          <li key={offer.id} className={securityCard}>
            <p className="font-semibold">
              <Link href={`/players/${offer.playerSlug}#desired-tournaments`} className="hover:text-neon">{offer.playerName}</Link>
              {" · "}{money(offer.amount)}
            </p>
            <p className="text-sm text-muted">{offer.tournamentName} · {offer.tournamentDate} · {offer.kind === "pay" ? "Direct payment" : "Offer"} · {offerStatusLabel(offer.status)}</p>
            {offer.terms ? <p className="text-sm">{offer.terms}</p> : null}
            {offer.status === "accepted" ? (
              <Link href={`/players/${offer.playerSlug}#desired-tournaments`} className="text-sm font-semibold text-forest">Pay this accepted offer</Link>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
