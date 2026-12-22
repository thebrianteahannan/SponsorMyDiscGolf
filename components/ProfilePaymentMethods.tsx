"use client";

import PaymentMethodsFields from "@/components/PaymentMethodsFields";
import { normalizePaymentMethods } from "@/lib/payments";
import type { PaymentMethods, PlayerProfile } from "@/lib/types";

export default function ProfilePaymentMethods({
  profile,
  onChange,
  flushTop = false,
  showSave = false,
  saving = false,
  error = "",
}: {
  profile: PlayerProfile;
  onChange: (methods: PaymentMethods) => void;
  flushTop?: boolean;
  showSave?: boolean;
  saving?: boolean;
  error?: string;
}) {
  return (
    <PaymentMethodsFields
      value={normalizePaymentMethods(profile.paymentMethods)}
      flushTop={flushTop}
      showSave={showSave}
      saving={saving}
      error={error}
      onChange={(method, value) =>
        onChange({
          ...normalizePaymentMethods(profile.paymentMethods),
          [method]: value,
        })
      }
    />
  );
}
