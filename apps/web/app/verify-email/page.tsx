"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { storeVerifiedSession } from "@/lib/storage";
import { RETURN_GAME, returnsToGame } from "@/components/game/gameReturn";
import type { UserAccount } from "@/lib/types";

const input = "mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2";
const button = "rounded-full bg-neon px-5 py-2 font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk disabled:opacity-50";

export default function VerifyEmailPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  const [returnToGame, setReturnToGame] = useState(false);
  const returnRef = useRef(false);

  async function verify(body: Record<string, string>, token = "") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
      });
      const data = (await response.json()) as { error?: string; user?: UserAccount; session?: { access_token?: string }; loginRequired?: boolean };
      if (!response.ok) throw new Error(data.error || "Could not confirm your email.");
      window.sessionStorage.removeItem("smdg-confirm-email");
      if (data.user && data.session?.access_token) {
        storeVerifiedSession(data.user, data.session.access_token);
        window.location.assign(returnRef.current ? RETURN_GAME : "/profile");
      } else {
        window.location.assign(returnRef.current ? "/login?returnTo=game" : "/login");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm your email.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    queueMicrotask(() => {
      returnRef.current = returnsToGame();
      setReturnToGame(returnRef.current);
      try {
        const saved = JSON.parse(window.sessionStorage.getItem("smdg-confirm-email") || "{}") as { email?: string; error?: string };
        if (saved.email) setEmail(saved.email);
        if (saved.error) setError(saved.error);
      } catch {
        // Ignore unavailable browser storage.
      }
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const query = new URLSearchParams(window.location.search);
      const token = hash.get("access_token");
      const tokenHash = query.get("token_hash");
      const linkError = hash.get("error_description") || query.get("error_description");
      if (linkError) setError(linkError);
      if (token || tokenHash) {
        window.history.replaceState(null, "", "/verify-email");
        void verify(tokenHash ? { tokenHash } : {}, token || "");
      }
    });
    // Run once when the confirmation page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function resend() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resend", email }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not resend the email.");
      setMessage("If this email has an unconfirmed account, a new confirmation email has been sent.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resend the email.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void verify({ email, code });
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl text-forest-dark">Confirm your email</h1>
      <p className="mt-2 text-muted">
        Open the confirmation link sent to your email, or enter the code from that email. After confirming, you can submit proof that the PDGA profile is yours.
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
        <label className="block text-sm">
          Email
          <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className={input} />
        </label>
        <label className="block text-sm">
          Confirmation code
          <input inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(event) => setCode(event.target.value)} className={input} />
        </label>
        {error ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}
        {message ? <p role="status" className="text-sm text-forest">{message}</p> : null}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={busy} className={button}>{busy ? "Please wait…" : "Confirm email"}</button>
          <button type="button" disabled={busy || !email} onClick={() => void resend()} className="rounded-full border border-line px-5 py-2 text-sm">
            Resend email
          </button>
        </div>
      </form>
      <p className="mt-4 text-sm text-muted">
        Already confirmed? <Link href={returnToGame ? "/login?returnTo=game" : "/login"} className="font-semibold text-forest">Log in</Link>
      </p>
    </div>
  );
}
