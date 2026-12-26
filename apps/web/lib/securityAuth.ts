import { isAdminUser } from "@/lib/securityStore";

export type AuthFactor = { id: string; factor_type: string; status: string; friendly_name?: string };
export type SecurityUser = {
  id: string;
  email?: string;
  email_confirmed_at?: string;
  factors?: AuthFactor[];
};

export function bearer(request: Request) {
  return request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
}

export async function userAuth<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase is not configured.");
  const response = await fetch(`${url}/auth/v1${path}`, {
    ...init,
    headers: {
      apikey: key,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const error = data as { msg?: string; message?: string; error_description?: string; error?: string } | null;
    throw new Error(error?.msg || error?.message || error?.error_description || error?.error || "Authentication request failed.");
  }
  return data as T;
}

export function tokenClaims(token: string): { aal?: string; iat?: number; sub?: string; session_id?: string } {
  try {
    return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
  } catch {
    return {};
  }
}

export function verifiedFactor(user: SecurityUser | null | undefined) {
  return user?.factors?.find((factor) => factor.status === "verified" && factor.factor_type === "totp");
}

export async function rawAuthUser(token: string): Promise<SecurityUser | null> {
  if (!token) return null;
  try {
    return await userAuth<SecurityUser>(token, "/user");
  } catch {
    return null;
  }
}

export async function verifyTotp(token: string, factorId: string, code: string) {
  const challenge = await userAuth<{ id: string }>(token, `/factors/${encodeURIComponent(factorId)}/challenge`, {
    method: "POST",
    body: JSON.stringify({}),
  });
  return userAuth<{ access_token: string; refresh_token?: string; user?: SecurityUser }>(
    token,
    `/factors/${encodeURIComponent(factorId)}/verify`,
    { method: "POST", body: JSON.stringify({ challenge_id: challenge.id, code }) },
  );
}

export async function requestAdmin(request: Request) {
  const { getAuthUser } = await import("@/lib/supabaseAuth");
  const token = bearer(request);
  if (!token) return null;
  const user = await getAuthUser(token);
  if (!user || !isAdminUser(user.id)) return null;
  return user;
}
