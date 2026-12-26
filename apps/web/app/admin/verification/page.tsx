"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { filledPaymentMethods, paymentHref, paymentLabel, paymentPublicId } from "@/lib/payments";
import type { PaymentAssessment } from "@/lib/paymentChecks";
import { securityButton, securityCard, securityInput, securityRequest, securitySecondary } from "@/lib/securityClient";
import type { Audit, Claim, Report } from "@/lib/securityStore";
import type { PaymentMethods } from "@/lib/types";

type ReviewClaim = Omit<Claim, "cancelTokenHash"> & {
  currentPlayer: {
    name: string;
    slug: string;
    division: string;
    userId: string | null;
    socials: Record<string, string>;
    paymentMethods: PaymentMethods | null;
  } | null;
  assessment: PaymentAssessment | null;
};

type Data = { claims: ReviewClaim[]; reports: Report[]; logs: Audit[] };

function PaymentList({ methods }: { methods?: Partial<PaymentMethods> | null }) {
  const filled = filledPaymentMethods(methods);
  if (!filled.length) return <p className="text-sm text-muted">None</p>;
  return (
    <ul className="space-y-1 text-sm">
      {filled.map((method) => {
        const value = methods?.[method] || "";
        const href = paymentHref(method, value);
        return (
          <li key={method} className="break-all">
            <span className="font-semibold">{paymentLabel(method)}:</span>{" "}
            {href ? <a href={href} target="_blank" rel="noreferrer noopener" className="text-forest underline">{paymentPublicId(method, value)}</a> : value}
          </li>
        );
      })}
    </ul>
  );
}

const checkColors = {
  pass: "text-neon",
  warning: "text-gold",
  fail: "text-[#ff8f8f]",
  info: "text-muted",
};

export default function VerificationAdminPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("pending");
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setData(await securityRequest<Data>("/api/admin/verification"));
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load).catch((err) => setError(err instanceof Error ? err.message : "Could not load payment requests."));
  }, [load]);

  async function act(action: string, claim?: ReviewClaim, reportId?: string) {
    const transfer = action === "approve" && Boolean(claim?.currentPlayer?.userId && claim.currentPlayer.userId !== claim.userId);
    if (transfer && !window.confirm("Transfer this profile to the new claimant? The previous owner will lose access and existing payment methods will be removed.")) return;
    if (action === "remove" && !window.confirm("Remove this owner's access and hide the profile's payment methods?")) return;
    if (action === "approve-pdga" && !window.confirm("Change this account's PDGA number? The current profile will be detached and its payment methods removed.")) return;
    setBusy(true);
    setError("");
    try {
      await securityRequest("/api/admin/verification", {
        action,
        userId: claim?.userId,
        reportId,
        note: claim ? notes[claim.userId] || "" : "",
        transfer,
        requestedAt: claim?.pendingPayment?.requestedAt,
      });
      if (claim) setNotes((current) => ({ ...current, [claim.userId]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update this request.");
    } finally {
      setBusy(false);
    }
  }

  const claims = (data?.claims.filter((claim) => {
    if (filter === "all") return true;
    if (filter === "pending") return Boolean(claim.pendingPayment || claim.pdgaChangeRequest || (claim.recovery && claim.status === "pending"));
    if (filter === "rejected") return !claim.pendingPayment && claim.paymentHistory?.[0]?.outcome === "rejected";
    if (filter === "approved") return claim.status === "approved" && filledPaymentMethods(claim.currentPlayer?.userId === claim.userId ? claim.currentPlayer.paymentMethods : null).length > 0;
    return claim.status === filter;
  }) ?? []).sort((a, b) => {
    if (filter !== "pending") return 0;
    return (a.assessment?.score ?? 101) - (b.assessment?.score ?? 101);
  });
  const openReports = data?.reports.filter((report) => report.status === "open") ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl text-forest-dark">Payment method review</h1>
      <p className="text-sm text-muted">
        New and changed payment methods stay hidden until you approve them. The automated score estimates how likely the payment details belong to the player; it does not confirm the recipient&apos;s identity.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-[#ff8f8f]">
          {error} <Link href="/profile" className="underline">Open your profile</Link>
        </p>
      ) : null}
      {!data && !error ? <p className="text-muted">Loading payment requests…</p> : null}
      {data ? (
        <>
          <label className="block max-w-xs text-sm">
            Show
            <select className={securityInput} value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="pending">Pending review</option>
              <option value="approved">Approved payments</option>
              <option value="rejected">Rejected payments</option>
              <option value="frozen">Frozen profiles</option>
              <option value="removed">Removed accounts</option>
              <option value="all">All accounts</option>
            </select>
          </label>

          {!claims.length ? <p className="text-muted">Nothing in this list.</p> : null}
          {claims.map((claim) => (
            <section key={claim.userId} className={securityCard}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl text-forest-dark">{claim.currentPlayer?.name || claim.profile.name}</h2>
                  <p className="break-all text-sm text-muted">PDGA #{claim.pdgaNumber} · {claim.email}</p>
                </div>
                {claim.assessment ? (
                  <span className={`rounded-full border border-line px-3 py-1 text-sm font-semibold ${
                    claim.assessment.level === "likely" ? "text-neon" : claim.assessment.level === "uncertain" ? "text-gold" : "text-[#ff8f8f]"
                  }`}>
                    {claim.assessment.score}/100 · {claim.assessment.level === "likely" ? "Likely valid" : claim.assessment.level === "uncertain" ? "Needs review" : "Suspicious"}
                  </span>
                ) : (
                  <span className="rounded-full border border-line px-3 py-1 text-xs uppercase">{claim.status === "approved" ? "active" : claim.status}</span>
                )}
              </div>
              <div className="flex flex-wrap gap-4 text-sm">
                <a className="text-forest underline" href={`https://www.pdga.com/player/${encodeURIComponent(claim.pdgaNumber)}`} target="_blank" rel="noreferrer">PDGA profile</a>
                {claim.currentPlayer ? <Link className="text-forest underline" href={`/players/${claim.currentPlayer.slug}`}>Current profile</Link> : null}
                <span className="text-muted">Account created {new Date(claim.createdAt).toLocaleDateString()}</span>
              </div>

              {claim.recovery || (claim.currentPlayer?.userId && claim.currentPlayer.userId !== claim.userId) ? (
                <p className="text-sm text-gold">Ownership dispute: another account may already control this profile.</p>
              ) : null}

              {claim.pendingPayment ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-inset p-3">
                    <p className="mb-2 text-sm font-semibold">Requested payment methods</p>
                    <PaymentList methods={claim.pendingPayment.methods} />
                    <p className="mt-2 text-xs text-muted">Submitted {new Date(claim.pendingPayment.requestedAt).toLocaleString()}</p>
                  </div>
                  <div className="rounded-xl bg-inset p-3">
                    <p className="mb-2 text-sm font-semibold">Previously approved</p>
                    <PaymentList methods={claim.currentPlayer?.userId === claim.userId ? claim.currentPlayer.paymentMethods : null} />
                  </div>
                </div>
              ) : claim.currentPlayer?.userId === claim.userId && filledPaymentMethods(claim.currentPlayer.paymentMethods).length ? (
                <div>
                  <p className="mb-1 text-sm font-semibold">Approved payment methods</p>
                  <PaymentList methods={claim.currentPlayer.paymentMethods} />
                </div>
              ) : null}

              {claim.assessment ? (
                <div>
                  <p className="mb-2 text-sm font-semibold">Automated checks</p>
                  <ul className="space-y-2 text-sm">
                    {claim.assessment.checks.map((check, index) => (
                      <li key={`${check.label}-${index}`} className="flex gap-2">
                        <span aria-hidden="true" className={checkColors[check.status]}>
                          {check.status === "pass" ? "✓" : check.status === "fail" ? "✕" : check.status === "warning" ? "!" : "–"}
                        </span>
                        <span className="min-w-0 break-words"><span className="font-semibold">{check.label}:</span> {check.detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {Object.values(claim.knownSocials ?? {}).some(Boolean) ? (
                <details className="text-sm">
                  <summary className="cursor-pointer text-forest">Previously linked social accounts</summary>
                  <ul className="mt-2">
                    {Object.entries(claim.knownSocials ?? {}).filter(([, url]) => url).map(([network, url]) => (
                      <li key={network} className="break-all">
                        {network}: {/^https?:\/\//i.test(url) ? <a href={url} target="_blank" rel="noreferrer" className="text-forest underline">{url}</a> : url}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}

              {claim.paymentHistory?.length ? (
                <details className="text-sm">
                  <summary className="cursor-pointer text-forest">Payment review history</summary>
                  <ul className="mt-2 space-y-2">
                    {claim.paymentHistory.map((item, index) => (
                      <li key={`${item.at}-${index}`}>
                        <p>{item.outcome === "approved" ? "Approved" : "Rejected"} · {new Date(item.at).toLocaleString()}{item.note ? ` · ${item.note}` : ""}</p>
                        <PaymentList methods={item.methods} />
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}

              <label className="block text-sm">
                Review note (optional)
                <input className={securityInput} value={notes[claim.userId] ?? ""} onChange={(event) => setNotes({ ...notes, [claim.userId]: event.target.value })} />
              </label>
              <div className="flex flex-wrap gap-2">
                {claim.pendingPayment ? (
                  <>
                    <button type="button" disabled={busy} className={securityButton} onClick={() => void act("approve-payment", claim)}>Approve payment methods</button>
                    <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act("reject-payment", claim)}>Reject payment methods</button>
                  </>
                ) : null}
                {claim.recovery && (claim.status === "pending" || claim.status === "rejected") ? (
                  <button type="button" disabled={busy} className={securityButton} onClick={() => void act("approve", claim)}>Transfer ownership</button>
                ) : null}
                {claim.recovery && claim.status === "pending" ? <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act("reject", claim)}>Reject ownership dispute</button> : null}
                {claim.status === "approved" ? <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act("freeze", claim)}>Freeze profile</button> : null}
                {claim.status === "frozen" ? <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act("unfreeze", claim)}>Restore profile</button> : null}
                {claim.status !== "removed" ? <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act("remove", claim)}>Remove access</button> : null}
              </div>
              {claim.pdgaChangeRequest ? (
                <div className="space-y-2 border-t border-line pt-3 text-sm">
                  <p>Requested PDGA number change to #{claim.pdgaChangeRequest.pdgaNumber}: {claim.pdgaChangeRequest.reason}</p>
                  <div className="flex gap-2">
                    <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act("approve-pdga", claim)}>Approve PDGA change</button>
                    <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act("reject-pdga", claim)}>Reject PDGA change</button>
                  </div>
                </div>
              ) : null}
            </section>
          ))}

          <section className={securityCard}>
            <h2 className="font-display text-2xl text-forest-dark">Reports and disputes ({openReports.length})</h2>
            {!openReports.length ? <p className="text-sm text-muted">No open reports.</p> : null}
            {openReports.map((report) => {
              const owner = data.claims.find((claim) => claim.pdgaNumber === report.pdgaNumber && claim.currentPlayer?.userId === claim.userId);
              return (
                <div key={report.id} className="space-y-2 border-t border-line pt-3 text-sm">
                  <p className="font-semibold">
                    {report.kind === "dispute" ? "Ownership dispute" : "Report"} ·{" "}
                    <Link href={`/players/${report.slug || `pdga-${report.pdgaNumber}`}`} className="text-forest underline">PDGA #{report.pdgaNumber}</Link>
                    {" · "}{new Date(report.createdAt).toLocaleString()}
                  </p>
                  <p className="whitespace-pre-wrap break-words">{report.reason}</p>
                  {report.contact ? <p className="text-muted">Contact: {report.contact}</p> : null}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act("resolve-report", undefined, report.id)}>Resolve report</button>
                    {owner?.status === "approved" ? <button type="button" disabled={busy} className={securitySecondary} onClick={() => void act("freeze", owner)}>Freeze reported profile</button> : null}
                  </div>
                </div>
              );
            })}
          </section>

          <section className={securityCard}>
            <h2 className="font-display text-2xl text-forest-dark">Security audit log</h2>
            {!data.logs.length ? <p className="text-sm text-muted">No security events yet.</p> : null}
            <ul className="space-y-2 text-sm">
              {data.logs.map((log) => (
                <li key={log.id} className="border-t border-line pt-2">
                  <span className="text-muted">{new Date(log.at).toLocaleString()} · </span>
                  {log.action} · PDGA #{log.pdgaNumber}
                  {log.detail ? <span className="text-muted"> · {log.detail}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}
    </div>
  );
}
