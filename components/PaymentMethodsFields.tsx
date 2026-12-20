"use client";

import { paymentHandle, paymentLabel, paymentPrefix } from "@/lib/payments";
import { PAYMENT_METHODS, type PaymentMethod, type PaymentMethods } from "@/lib/types";

export default function PaymentMethodsFields({
  value,
  onChange,
}: {
  value: PaymentMethods;
  onChange: (method: PaymentMethod, next: string) => void;
}) {
  return (
    <section className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-2xl text-forest-dark">Payment methods</h2>
      <p className="text-sm text-muted">
        Add the accounts sponsors can use to send you money. These show on your public profile.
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
    </section>
  );
}
