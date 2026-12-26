"use client";

import Link from "next/link";
import { useState } from "react";
import { securityButton, securityCard, securitySecondary } from "@/lib/securityClient";

export default function SecurityActionPage() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(freeze: boolean) {
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams(window.location.search);
      const response = await fetch("/api/security/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user: params.get("user"), token: params.get("token"), freeze }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not cancel the payment change.");
      setMessage(freeze ? "The payment change was canceled and your profile was frozen." : "The payment change was canceled.");
      window.history.replaceState(null, "", "/security-action");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel the payment change.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:px-6">
      <section className={securityCard}>
        <h1 className="font-display text-3xl text-forest-dark">Cancel payment change</h1>
        {message ? <p role="status">{message}</p> : (
          <>
            <p className="text-sm text-muted">Cancel the pending payment change. If someone else accessed your account, freeze your profile as well.</p>
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={busy} className={securityButton} onClick={() => void submit(false)}>Cancel payment change</button>
              <button type="button" disabled={busy} className={securitySecondary} onClick={() => void submit(true)}>Cancel and freeze profile</button>
            </div>
          </>
        )}
        {error ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}
        <Link href="/profile" className="block text-sm text-forest underline">Go to my profile</Link>
      </section>
    </div>
  );
}
