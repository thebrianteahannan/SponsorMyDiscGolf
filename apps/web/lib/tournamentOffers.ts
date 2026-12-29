export type OfferStatus = "pending" | "accepted" | "declined" | "paid";
export type OfferKind = "pay" | "offer";

export type TournamentOffer = {
  id: string;
  sponsorId: string;
  sponsorName: string;
  playerUserId: string;
  playerSlug: string;
  playerName: string;
  tournamentId: string;
  tournamentName: string;
  tournamentDate: string;
  amount: number;
  terms: string;
  kind: OfferKind;
  status: OfferStatus;
  createdAt: string;
  updatedAt: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
};

export const OFFER_TERMS_HINT =
  "I'll pay for your tournament if you wear my shirt, use my sandbag, post about our brand and the tournament every day this week, and share a recap. We'll pay the entry and send you a shirt.";

export function offerStatusLabel(status: OfferStatus) {
  if (status === "pending") return "Waiting for the player";
  if (status === "accepted") return "Accepted";
  if (status === "declined") return "Declined";
  return "Paid";
}

export function validAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 100000;
}

export function guestOfferContact(name: unknown, email: unknown, phone: unknown) {
  return {
    contactName: typeof name === "string" ? name.trim().slice(0, 80) : "",
    contactEmail: typeof email === "string" ? email.trim().slice(0, 120) : "",
    contactPhone: typeof phone === "string" ? phone.trim().slice(0, 40) : "",
  };
}

export function guestContactError(name: string, email: string, phone: string) {
  if (name.length < 2) return "Enter your name.";
  if (!email && !phone) return "Enter a phone number or email address.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
  const digits = phone.replace(/\D/g, "");
  if (phone && (digits.length < 7 || digits.length > 15)) return "Enter a valid phone number.";
  return "";
}

export function offerContactLine(offer: Pick<TournamentOffer, "contactEmail" | "contactPhone">) {
  return [offer.contactEmail, offer.contactPhone].filter(Boolean).join(" · ");
}
