"use client";

import { FormEvent, useState } from "react";
import { securityButton, securityInput, securitySecondary } from "@/lib/securityClient";

export default function ReportImpersonation({ pdgaNumber, slug }: { pdgaNumber: string; slug: string }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dispute, setDispute] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pdgaNumber,
          slug,
          reason: String(form.get("reason") ?? ""),
          contact: String(form.get("contact") ?? ""),
          dispute,
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not send your report.");
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send your report.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <p role="status" className="text-sm text-muted">Your report was sent to the administrator for review.</p>;

  return (
    <div className="text-sm">
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="text-muted underline hover:text-forest">
          Report impersonation
        </button>
      ) : (
        <form onSubmit={submit} className="space-y-3 rounded-2xl border border-line bg-card p-5">
          <h2 className="font-display text-xl text-forest-dark">Report impersonation</h2>
          <label className="block">
            What is wrong with this profile?
            <textarea name="reason" required minLength={10} maxLength={3000} rows={4} className={securityInput} />
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={dispute} onChange={(event) => setDispute(event.target.checked)} className="mt-1" />
            This is my player profile, and I want to recover ownership.
          </label>
          {dispute ? <p className="text-muted">Submitting an ownership dispute hides this profile&apos;s payment methods until an administrator reviews it.</p> : null}
          <label className="block">
            Your email {dispute ? "(required)" : "(optional)"}
            <input name="contact" type="email" required={dispute} className={securityInput} />
          </label>
          {error ? <p role="alert" className="text-[#ff8f8f]">{error}</p> : null}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className={securityButton}>{busy ? "Sending…" : "Send report"}</button>
            <button type="button" onClick={() => setOpen(false)} className={securitySecondary}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
