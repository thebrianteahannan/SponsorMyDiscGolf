import { EMPTY_PAYMENT_METHODS, type PaymentMethod, type PaymentMethods } from "@/lib/types";

export function normalizePaymentMethods(value?: Partial<PaymentMethods> | null): PaymentMethods {
  return {
    venmo: paymentHandle("venmo", value?.venmo ?? ""),
    paypal: paymentHandle("paypal", value?.paypal ?? ""),
    cashapp: paymentHandle("cashapp", value?.cashapp ?? ""),
    zelle: value?.zelle?.trim() ?? "",
  };
}

export function paymentLabel(method: PaymentMethod) {
  if (method === "cashapp") return "Cash App";
  if (method === "paypal") return "PayPal";
  return method.charAt(0).toUpperCase() + method.slice(1);
}

export function paymentPrefix(method: PaymentMethod) {
  if (method === "venmo") return "venmo.com/";
  if (method === "paypal") return "paypal.me/";
  if (method === "cashapp") return "cash.app/$";
  return "";
}

export function paymentHandle(method: PaymentMethod, value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (method === "venmo") {
    return trimmed.replace(/^(?:https?:\/\/)?(?:www\.)?venmo\.com\/(?:u\/)?/i, "").replace(/^@/, "").replace(/\/$/, "");
  }
  if (method === "paypal") {
    return trimmed
      .replace(/^(?:https?:\/\/)?(?:www\.)?(?:paypal\.me|paypal\.com\/paypalme)\//i, "")
      .replace(/^@/, "")
      .replace(/\/$/, "");
  }
  if (method === "cashapp") {
    return trimmed.replace(/^(?:https?:\/\/)?(?:www\.)?cash\.app\/\$?/i, "").replace(/^\$/, "").replace(/\/$/, "");
  }
  return trimmed;
}

export function paymentPublicId(method: PaymentMethod, value: string) {
  const handle = paymentHandle(method, value);
  if (!handle) return "";
  if (method === "venmo") return `@${handle}`;
  if (method === "cashapp") return `$${handle}`;
  return handle;
}

export function paymentHref(method: PaymentMethod, value: string) {
  const handle = paymentHandle(method, value);
  if (!handle) return "";
  if (method === "venmo") return `https://venmo.com/${handle}`;
  if (method === "paypal") return `https://paypal.me/${handle}`;
  if (method === "cashapp") return `https://cash.app/$${handle}`;
  return "";
}

export function filledPaymentMethods(value?: Partial<PaymentMethods> | null) {
  const methods = normalizePaymentMethods(value ?? EMPTY_PAYMENT_METHODS);
  return (Object.keys(methods) as PaymentMethod[]).filter((method) => methods[method]);
}
