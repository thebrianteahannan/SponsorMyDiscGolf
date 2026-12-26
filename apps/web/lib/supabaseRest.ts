function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase is not configured.");
  return { url: url.replace(/\/$/, ""), key };
}

export async function supabaseRest<T>(path: string, init: RequestInit = {}) {
  const { url, key } = supabaseConfig();
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("Authorization", `Bearer ${key}`);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`${url}${path}`, { ...init, headers, cache: "no-store" });
  const text = await response.text();
  const data = text ? (JSON.parse(text) as T) : (null as T);
  if (!response.ok) {
    const message = typeof data === "object" && data && "message" in data ? String((data as { message?: string }).message) : text;
    throw new Error(message || `Supabase request failed (${response.status}).`);
  }
  if (
    init.method &&
    init.method.toUpperCase() !== "GET" &&
    (path.startsWith("/rest/v1/players?") || path === "/rest/v1/players")
  ) {
    const shared = globalThis as typeof globalThis & {
      __updateAdminPlayerSearch?: (body: unknown) => void;
    };
    shared.__updateAdminPlayerSearch?.(init.method.toUpperCase() === "POST" ? init.body : null);
  }
  return data;
}

export async function supabaseAuth<T>(path: string, init: RequestInit = {}) {
  return supabaseRest<T>(`/auth/v1${path}`, init);
}
