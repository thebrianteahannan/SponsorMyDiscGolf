"use client";

import { paymentHandle, paymentLabel, paymentPrefix } from "@/lib/payments";
import { PAYMENT_METHODS, type PaymentMethod, type PaymentMethods } from "@/lib/types";

export const RECEIVE_PAYMENTS_ID = "receive-payments";

export default function PaymentMethodsFields({
  value,
  onChange,
  flushTop = false,
  showSave = false,
  saving = false,
  error = "",
}: {
  value: PaymentMethods;
  onChange: (method: PaymentMethod, next: string) => void;
  flushTop?: boolean;
  showSave?: boolean;
  saving?: boolean;
  error?: string;
}) {
  return (
    <section
      id={RECEIVE_PAYMENTS_ID}
      className={`${flushTop ? "" : "mt-6"} scroll-mt-24 space-y-4 rounded-2xl border border-line bg-card p-5`}
    >
      <h2 className="font-display text-2xl text-forest-dark">Receive payments</h2>
      <p className="text-sm text-muted">
        Add the accounts sponsors can use to send you money. After an administrator approves them, these details will be visible to anyone who visits your public profile. For Zelle, consider using a separate email address to keep your personal email or phone number private.
      </p>
      {PAYMENT_METHODS.map((method) => {
        const prefix = paymentPrefix(method);
        return (
          <label key={method} className="block text-sm">
            {paymentLabel(method)}
            <div className="mt-1 flex overflow-hidden rounded-lg border border-line bg-inset">
              {prefix ? (
                <span className="flex shrink-0 items-center border-r border-line px-2 text-xs text-muted">
                  {prefix}
                </span>
              ) : null}
              <input
                aria-label={paymentLabel(method)}
                className="min-w-0 flex-1 bg-transparent px-3 py-2"
                value={paymentHandle(method, value[method])}
                onChange={(event) => onChange(method, event.target.value)}
                placeholder={method === "zelle" ? "Email or phone number" : "username"}
              />
            </div>
          </label>
        );
      })}
      {showSave ? (
        <div className="pt-1">
          {error ? <p className="mb-3 text-sm text-[#ff8f8f]">{error}</p> : null}
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-neon px-5 py-3 font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk hover:bg-[#6bff92]"
          >
            {saving ? "Saving…" : "Save payments"}
          </button>
        </div>
      ) : null}
    </section>
  );
}
