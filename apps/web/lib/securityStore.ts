import { createHash, randomUUID } from "node:crypto";
import { supabaseRest } from "@/lib/supabaseRest";
import type { PaymentMethods, PlayerProfile } from "@/lib/types";

export const ADMIN_USER_ID = process.env.ADMIN_USER_ID || "303abb49-f5c2-4eea-8813-ec93b053f537";
const ADDITIONAL_ADMIN_USER_ID = "66cb51b7-11a3-4dc3-acf1-7b698f48deef";

export function isAdminUser(userId?: string | null) {
  return Boolean(userId && (userId === ADMIN_USER_ID || userId === ADDITIONAL_ADMIN_USER_ID));
}

export type ClaimStatus = "pending" | "approved" | "rejected" | "frozen" | "removed";

export type Claim = {
  userId: string;
  email: string;
  pdgaNumber: string;
  status: ClaimStatus;
  profile: PlayerProfile;
  evidence: string;
  verificationCode: string;
  emailVerified: boolean;
  guardian?: { name: string; email: string };
  junior?: boolean;
  recovery?: boolean;
  knownSocials?: Record<string, string>;
  knownEmail?: string;
  knownName?: string;
  knownHometown?: string;
  knownPdga?: boolean;
  previousPayments?: PaymentMethods;
  signupNetwork?: string;
  pdgaChangeRequest?: { pdgaNumber: string; reason: string } | null;
  cancelTokenHash?: string;
  createdAt: string;
  updatedAt: string;
  reviewNote?: string;
  pendingPayment?: {
    methods: PaymentMethods;
    requestedAt: string;
    availableAt?: string;
    network?: string;
  } | null;
  paymentHistory?: { methods: PaymentMethods; at: string; outcome: "rejected" | "approved"; note?: string }[];
  notices: { at: string; message: string }[];
};

export type Report = {
  id: string;
  pdgaNumber: string;
  slug: string;
  reason: string;
  contact: string;
  createdAt: string;
  status: "open" | "resolved";
  kind?: "report" | "dispute";
  reporterId?: string;
};

export type Audit = {
  id: string;
  at: string;
  actor: string;
  action: string;
  pdgaNumber: string;
  detail?: string;
};

type Row<T> = { id: string; result: T; created_at: string };

export function recordId(kind: string, key: string) {
  const h = createHash("sha256").update(`smdg-security-${kind}-${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export async function readRecord<T>(kind: string, key: string): Promise<T | null> {
  const rows = await supabaseRest<Row<T>[]>(
    `/rest/v1/scraper_jobs?id=eq.${recordId(kind, key)}&kind=eq.security-${kind}&select=id,result,created_at`,
  );
  return rows?.[0]?.result ?? null;
}

export async function writeRecord<T>(kind: string, key: string, value: T) {
  const now = new Date().toISOString();
  await supabaseRest("/rest/v1/scraper_jobs?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      id: recordId(kind, key),
      kind: `security-${kind}`,
      status: "done",
      message: "",
      payload: {},
      result: value,
      updated_at: now,
    }),
  });
}

export async function listRecords<T>(kind: string, limit = 10000): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; offset < limit; offset += 1000) {
    const size = Math.min(1000, limit - offset);
    const rows = await supabaseRest<Row<T>[]>(
      `/rest/v1/scraper_jobs?kind=eq.security-${kind}&select=id,result,created_at&order=created_at.desc,id.asc&limit=${size}&offset=${offset}`,
    );
    all.push(...(rows ?? []).map((row) => row.result));
    if (!rows || rows.length < size) break;
  }
  return all;
}

export async function audit(actor: string, action: string, pdgaNumber: string, detail?: string) {
  const id = randomUUID();
  await writeRecord<Audit>("audit", id, {
    id,
    at: new Date().toISOString(),
    actor,
    action,
    pdgaNumber,
    ...(detail ? { detail } : {}),
  });
}

const shared = globalThis as typeof globalThis & {
  __securityLock?: Promise<void>;
  __securityRates?: Map<string, number[]>;
};

export async function securityLock<T>(fn: () => Promise<T>): Promise<T> {
  const previous = shared.__securityLock ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  shared.__securityLock = previous.then(() => current);
  await previous;
  try {
    return await fn();
  } finally {
    release();
  }
}

export function rateLimit(key: string, max: number, windowMs: number) {
  const rates = (shared.__securityRates ??= new Map<string, number[]>());
  const now = Date.now();
  if (rates.size > 5000) {
    for (const [k, values] of rates) {
      if (!values.some((time) => now - time < 60 * 60 * 1000)) rates.delete(k);
    }
  }
  const recent = (rates.get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= max) {
    rates.set(key, recent);
    return false;
  }
  recent.push(now);
  rates.set(key, recent);
  return true;
}

export function requestIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
}

export function isJunior(profile: Pick<PlayerProfile, "division">) {
  return /^(?:[MF]J|J)\d*/i.test(profile.division || "");
}
