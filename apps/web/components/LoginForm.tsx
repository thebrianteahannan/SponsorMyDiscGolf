"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { AuthFlowError, loginUser } from "@/lib/storage";
import { RETURN_GAME, returnsToGame } from "@/components/game/gameReturn";

export default function LoginForm() {
  useBrowserStorage();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [mfa, setMfa] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");

    if (!email || !password) {
      setError("Email and password are required.");
      return;
    }

    setPending(true);
    setError("");
    try {
      const user = await loginUser(email, password, String(form.get("code") ?? "").trim());
      window.location.assign(returnsToGame() ? RETURN_GAME : user.sponsor ? "/sponsors" : "/profile");
    } catch (err) {
      if (err instanceof AuthFlowError && err.details.mfaRequired) setMfa(true);
      if (err instanceof AuthFlowError && err.details.confirmationRequired) setConfirmEmail(err.details.email || email);
      setError(err instanceof Error ? err.message : "Could not log in.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-md px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl text-forest-dark">Log in</h1>
      <p className="mt-2 text-muted">
        Use the email or PDGA number and password from when you created your profile.
      </p>
      <div className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
        <label className="block text-sm">
          Email or PDGA number
          <input
            name="email"
            type="text"
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Password
          <input
            name="password"
            type="password"
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
          />
        </label>
        {mfa ? (
          <label className="block text-sm">
            Authenticator code
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              required
              className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
            />
          </label>
        ) : null}
        {error ? <p className="text-sm text-[#ff8f8f]">{error}</p> : null}
        {confirmEmail ? (
          <Link
            href={returnsToGame() ? "/verify-email?returnTo=game" : "/verify-email"}
            onClick={() => window.sessionStorage.setItem("smdg-confirm-email", JSON.stringify({ email: confirmEmail }))}
            className="block text-sm font-semibold text-forest"
          >
            Confirm your email
          </Link>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-neon px-5 py-2 font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk hover:bg-[#6bff92]"
        >
          {pending ? "Logging in…" : "Log in"}
        </button>
      </div>
      <p className="mt-4 text-sm text-muted">
        New here?{" "}
        <Link href={returnsToGame() ? "/profile?returnTo=game" : "/profile"} className="font-semibold text-forest">
          Create a profile
        </Link>
        <span className="mt-2 block">
          Want to advertise?{" "}
          <Link href="/sponsors" className="font-semibold text-forest">Sign up as a sponsor</Link>
        </span>
      </p>
    </form>
  );
}
