"use client";

import { FormEvent, useState } from "react";
import { saveInquiry } from "@/lib/storage";
import { sponsorshipInterestsFor } from "@/lib/blankProfile";
import { SPONSORSHIP_INTERESTS, type PlayerProfile } from "@/lib/types";
import { interestLabel } from "@/lib/format";

export default function ContactForm({ player }: { player: PlayerProfile }) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim();
    const message = String(form.get("message") ?? "").trim();

    if (!name || !email || !message) {
      setError("Name, email, and a message are required.");
      return;
    }

    try {
      await saveInquiry({
      id: crypto.randomUUID(),
      playerId: player.id,
      playerSlug: player.slug,
      playerName: player.name,
      name,
      email,
      organization: String(form.get("organization") ?? "").trim(),
      offerType: (String(form.get("offerType") ?? "general") || "general") as
        | "general"
        | (typeof SPONSORSHIP_INTERESTS)[number],
      message,
      createdAt: new Date().toISOString(),
      });
      setError("");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send that message.");
    }
  }

  if (sent) {
    return (
      <div className="rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Message sent</h2>
        <p className="mt-2 text-muted">
          Thanks for reaching out to {player.name}. They can read this message
          after they log in to their profile.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-2xl text-forest-dark">Contact {player.name}</h2>
      <p className="mt-1 text-sm text-muted">
        Sponsors, companies, and individuals can send a note here.
      </p>
      <div className="mt-4 grid gap-3">
        <label className="text-sm">
          Your name
          <input name="name" className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2" />
        </label>
        <label className="text-sm">
          Email
          <input name="email" type="email" className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2" />
        </label>
        <label className="text-sm">
          Organization
          <input name="organization" className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2" />
        </label>
        <label className="text-sm">
          Offer type
          <select name="offerType" className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2" defaultValue="general">
            <option value="general">General inquiry</option>
            {sponsorshipInterestsFor(player.division).map((interest) => (
              <option key={interest} value={interest}>
                {interestLabel(interest)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Message
          <textarea name="message" rows={4} className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2" />
        </label>
      </div>
      {error ? <p className="mt-3 text-sm text-[#ff8f8f]">{error}</p> : null}
      <button
        type="submit"
        className="mt-4 rounded-full bg-neon px-5 py-2 font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk hover:bg-[#6bff92]"
      >
        Send message
      </button>
    </form>
  );
}
