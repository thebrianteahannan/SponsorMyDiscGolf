"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import PaymentMethodsFields from "@/components/PaymentMethodsFields";
import { filledPaymentMethods, normalizePaymentMethods, paymentLabel, paymentPublicId } from "@/lib/payments";
import { securityButton, securityCard, securityInput, securityRequest, securitySecondary } from "@/lib/securityClient";
import { refreshCurrentUser, updateAccessToken } from "@/lib/storage";
import type { PaymentMethods } from "@/lib/types";

type Security = {
  status: "pending" | "approved" | "rejected" | "frozen" | "removed";
  pdgaNumber: string;
  reviewNote: string;
  junior: boolean;
  recovery: boolean;
  pendingPayment: { methods: PaymentMethods; requestedAt: string } | null;
  paymentMethods: PaymentMethods;
  notices: { at: string; message: string }[];
  pdgaChangeRequest: { pdgaNumber: string; reason: string } | null;
  mfaEnabled: boolean;
  isAdmin: boolean;
  disputed: boolean;
  slug: string;
};

export default function AccountSecurity() {
  const [data, setData] = useState<Security | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [enrollment, setEnrollment] = useState<{ factorId: string; qrCode: string; secret: string } | null>(null);
  const [methods, setMethods] = useState<PaymentMethods>(normalizePaymentMethods());
  const [newPdga, setNewPdga] = useState("");
  const [reason, setReason] = useState("");
  const [contactEmail, setContactEmail] = useState("");

  const load = useCallback(async () => {
    const next = await securityRequest<Security>("/api/security");
    setData(next);
    setMethods(normalizePaymentMethods(next.pendingPayment?.methods ?? next.paymentMethods));
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load).catch((err) => setError(err instanceof Error ? err.message : "Could not load account security."));
  }, [load]);

  async function act(action: string, extra: Record<string, unknown> = {}, success = "Saved.") {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await securityRequest<{ factorId?: string; qrCode?: string; secret?: string; accessToken?: string }>(
        "/api/security",
        { action, password, code, ...extra },
      );
      if (action === "enroll" && result.factorId && result.secret) {
        setEnrollment({ factorId: result.factorId, qrCode: result.qrCode || "", secret: result.secret });
      }
      if (result.accessToken) {
        updateAccessToken(result.accessToken);
        setEnrollment(null);
      }
      setPassword("");
      setCode("");
      await load();
      if (action === "contact-email") {
        await refreshCurrentUser();
        window.location.reload();
      }
      setMessage(success);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete that request.");
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return error ? <p role="alert" className="mx-auto max-w-3xl px-4 pt-6 text-sm text-[#ff8f8f]">{error}</p> : null;
  }

  const approved = data.status === "approved";
  const qr = enrollment?.qrCode
    ? enrollment.qrCode.startsWith("data:")
      ? enrollment.qrCode
      : `data:image/svg+xml;utf-8,${encodeURIComponent(enrollment.qrCode)}`
    : "";

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pt-8 sm:px-6">
      <section id="account-security" className={securityCard}>
        <h2 className="font-display text-2xl text-forest-dark">Account security</h2>
        {approved ? null : data.status === "frozen" ? (
          <p className="text-sm text-gold">Your profile is frozen. Payment methods are hidden, and changes are disabled until an administrator restores it.</p>
        ) : (
          <p className="text-sm">
            {data.recovery
              ? `Your ownership dispute for PDGA #${data.pdgaNumber} ${data.status === "rejected" ? "was rejected" : "is waiting for administrator review"}.`
              : "You do not currently have access to manage this player profile."}
          </p>
        )}
        {data.reviewNote ? <p className="text-sm text-muted">Administrator note: {data.reviewNote}</p> : null}
        {data.disputed ? <p className="text-sm text-gold">An ownership dispute is under review. Payment methods are hidden until it is resolved.</p> : null}

        {data.status !== "frozen" && data.status !== "removed" ? (
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-forest">
              Two-factor authentication (optional): {data.mfaEnabled ? "Enabled" : "Set up"}
            </summary>
            <div className="mt-3 space-y-3">
              {data.mfaEnabled ? (
                <p className="text-sm text-muted">Your account requires an authenticator code when you log in.</p>
              ) : enrollment ? (
                <>
                  <p className="text-sm text-muted">Scan this QR code with your authenticator app, or enter the setup key manually.</p>
                  {qr ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qr} alt="Authenticator setup QR code" className="h-44 w-44 rounded-lg bg-white p-2" />
                  ) : null}
                  <p className="break-all font-mono text-sm">{enrollment.secret}</p>
                  <label className="block text-sm">
                    Authenticator code
                    <input className={securityInput} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
                  </label>
                  <button type="button" disabled={busy} className={securityButton} onClick={() => void act("confirm-mfa", { factorId: enrollment.factorId }, "Two-factor authentication enabled.")}>
                    Enable two-factor authentication
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted">Add an authenticator code when you log in for extra account protection.</p>
                  <label className="block text-sm">
                    Current password
                    <input type="password" autoComplete="current-password" className={securityInput} value={password} onChange={(e) => setPassword(e.target.value)} />
                  </label>
                  <button type="button" disabled={busy} className={securityButton} onClick={() => void act("enroll", {}, "Scan the QR code to finish setup.")}>
                    Set up authenticator
                  </button>
                </>
              )}
            </div>
          </details>
        ) : null}

        {data.notices.length ? (
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-forest">Security notifications ({data.notices.length})</summary>
            <ul className="mt-3 space-y-2 text-sm">
              {data.notices.map((notice, index) => (
                <li key={`${notice.at}-${index}`}>
                  <span className="text-muted">{new Date(notice.at).toLocaleString()}: </span>{notice.message}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        {data.isAdmin ? <Link href="/admin/verification" className="inline-block text-sm font-semibold text-forest underline">Review payment methods</Link> : null}
        {error ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}
        {message ? <p role="status" className="text-sm text-forest">{message}</p> : null}
      </section>

      {approved ? (
        <div className="space-y-3">
          <PaymentMethodsFields
            value={methods}
            onChange={(method, value) => setMethods((current) => ({ ...current, [method]: value }))}
          />
          <div className={securityCard}>
            {data.pendingPayment ? (
              <div className="rounded-xl bg-inset p-3 text-sm">
                <p className="text-gold">Awaiting administrator approval. These payment changes are hidden from the public.</p>
                {filledPaymentMethods(data.paymentMethods).length ? (
                  <p className="mt-1 text-muted">
                    Previously approved: {filledPaymentMethods(data.paymentMethods).map((method) => `${paymentLabel(method)} ${paymentPublicId(method, data.paymentMethods[method])}`).join(", ")}
                  </p>
                ) : null}
                <button type="button" disabled={busy} className={`${securitySecondary} mt-2`} onClick={() => void act("cancel-payment", {}, "Payment change canceled.")}>
                  Cancel payment change
                </button>
              </div>
            ) : null}
            <button type="button" disabled={busy} className={securityButton} onClick={() => void act("payment", { methods }, "Payment methods saved.")}>
              Save payment methods
            </button>
            {error ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}
          </div>
        </div>
      ) : null}

      {data.status !== "frozen" && data.status !== "removed" ? (
        <details className={securityCard}>
          <summary className="cursor-pointer font-semibold text-forest">Change PDGA number or contact email</summary>
          <p className="text-sm text-muted">Your PDGA number is locked to your account. Changing it requires administrator approval.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">New PDGA number<input className={securityInput} value={newPdga} onChange={(e) => setNewPdga(e.target.value)} /></label>
            <label className="text-sm">Reason for change<input className={securityInput} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          </div>
          {data.pdgaChangeRequest ? <p className="text-sm text-gold">Change to PDGA #{data.pdgaChangeRequest.pdgaNumber} is awaiting review.</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">Current password<input type="password" autoComplete="current-password" className={securityInput} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
            {data.mfaEnabled ? <label className="text-sm">Authenticator code<input inputMode="numeric" autoComplete="one-time-code" className={securityInput} value={code} onChange={(e) => setCode(e.target.value)} /></label> : null}
          </div>
          <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act("request-pdga", { pdgaNumber: newPdga, reason }, "PDGA number change requested.")}>
            Request PDGA number change
          </button>
          {approved ? (
            <div className="space-y-3 border-t border-line pt-4">
              <label className="block text-sm">New public contact email<input type="email" className={securityInput} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} /></label>
              <p className="text-sm text-muted">Enter your current password above. Your login email and security notifications will stay with your original account email.</p>
              <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act("contact-email", { email: contactEmail })}>
                Change contact email
              </button>
            </div>
          ) : null}
          {approved ? (
            <div className="border-t border-line pt-4">
              <button
                type="button"
                disabled={busy}
                className={securitySecondary}
                onClick={() => {
                  if (window.confirm("Freeze your profile and hide all payment methods? An administrator will need to restore it.")) {
                    void act("freeze", {}, "Profile frozen.").then(() => window.location.reload());
                  }
                }}
              >
                Freeze my profile
              </button>
            </div>
          ) : null}
        </details>
      ) : null}
    </div>
  );
}
