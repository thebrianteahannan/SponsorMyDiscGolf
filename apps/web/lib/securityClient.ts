import { getAccessToken } from "@/lib/storage";

export async function securityRequest<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
  const token = getAccessToken();
  const response = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Could not complete that request.");
  return data as T;
}

export const securityInput = "mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2";
export const securityButton = "rounded-full bg-neon px-5 py-2 font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk disabled:opacity-50";
export const securitySecondary = "rounded-full border border-line px-4 py-2 text-sm font-semibold text-forest disabled:opacity-50";
export const securityCard = "scroll-mt-24 space-y-4 rounded-2xl border border-line bg-card p-5";
