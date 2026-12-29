import { supabaseAuth, supabaseRest } from "@/lib/supabaseRest";
import { tokenClaims, verifiedFactor, type SecurityUser } from "@/lib/securityAuth";

export async function createAuthUser(email: string, password: string) {
  return supabaseAuth<{ id: string; email?: string }>("/admin/users", {
    method: "POST",
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
}

export async function signInWithPassword(email: string, password: string) {
  return supabaseAuth<{
    access_token?: string;
    refresh_token?: string;
    user?: { id: string; email?: string };
  }>("/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function refreshAuthSession(refreshToken: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") ?? "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!url || !key) throw new Error("Supabase is not configured.");
  const response = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
    cache: "no-store",
  });
  if (response.status === 400 || response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("Could not refresh the login.");
  return (await response.json()) as {
    access_token?: string;
    refresh_token?: string;
    user?: { id: string; email?: string };
  };
}

export async function getAuthUser(token: string) {
  const { url, key } = {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") ?? "",
    key: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  };
  const response = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: key, Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) return null;
  const user = (await response.json()) as SecurityUser;
  if (verifiedFactor(user) && tokenClaims(token).aal !== "aal2") return null;
  const { readRecord } = await import("@/lib/securityStore");
  const claim = await readRecord<import("@/lib/securityStore").Claim>("claim", user.id);
  if (claim && claim.status === "removed") return null;
  return user as { id: string; email?: string };
}

export async function getAuthEmailByUserId(userId: string) {
  try {
    const user = await supabaseAuth<{ email?: string }>(`/admin/users/${encodeURIComponent(userId)}`);
    return user.email?.trim().toLowerCase() || null;
  } catch {
    return null;
  }
}

export async function findPlayerByUserId(userId: string) {
  const rows = await supabaseRest<Array<{ pdga_number: string; email: string | null; data: unknown }>>(
    `/rest/v1/players?user_id=eq.${encodeURIComponent(userId)}&select=pdga_number,email,data`,
  );
  return rows[0] ?? null;
}

export async function findPlayerByEmail(email: string) {
  const rows = await supabaseRest<Array<{ pdga_number: string }>>(
    `/rest/v1/players?email=eq.${encodeURIComponent(email)}&select=pdga_number`,
  );
  return rows[0] ?? null;
}
