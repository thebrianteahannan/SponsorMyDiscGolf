import { createHash, randomBytes } from "node:crypto";
import { backlogToProfile, getBacklogBySlug, getBacklogPlayer, publishProfile, type BacklogPlayer } from "@/lib/playerBacklog";
import { backlogToRow, type PlayerRow } from "@/lib/playerMap";
import { normalizePaymentMethods } from "@/lib/payments";
import {
  isAdminUser,
  isJunior,
  listRecords,
  readRecord,
  writeRecord,
  type Claim,
  type Report,
} from "@/lib/securityStore";
import { findPlayerByUserId, getAuthEmailByUserId } from "@/lib/supabaseAuth";
import { supabaseRest } from "@/lib/supabaseRest";
import { EMPTY_PAYMENT_METHODS, PAYMENT_METHODS, type PaymentMethods, type PlayerProfile } from "@/lib/types";

export function networkHash(ip: string) {
  if (ip === "local" || ip === "::1" || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) return undefined;
  return createHash("sha256").update(`smdg-network-${ip}`).digest("hex");
}

export function verificationCode() {
  return `SMDG-${randomBytes(4).toString("hex").toUpperCase()}`;
}

export async function saveClaim(claim: Claim) {
  claim.updatedAt = new Date().toISOString();
  // Prevent an older running version from publishing payments without administrator approval.
  if (claim.pendingPayment) claim.pendingPayment.availableAt = "9999-12-31T00:00:00.000Z";
  await writeRecord("claim", claim.userId, claim);
}

export async function ownerClaim(userId: string): Promise<Claim | null> {
  const existing = await readRecord<Claim>("claim", userId);
  if (existing) return existing;
  const row = await findPlayerByUserId(userId);
  if (!row) return null;
  const player = await getBacklogPlayer(row.pdga_number);
  if (!player || player.userId !== userId) return null;
  const now = new Date().toISOString();
  const email = (await getAuthEmailByUserId(userId)) || "";
  return {
    userId,
    email,
    pdgaNumber: player.pdgaNumber,
    status: isAdminUser(userId) ? "approved" : "pending",
    profile: { ...backlogToProfile(player), id: userId },
    evidence: "",
    verificationCode: verificationCode(),
    emailVerified: true,
    junior: isJunior({ division: player.division || "MA1" }),
    knownSocials: player.socials ? { ...player.socials } : {},
    createdAt: now,
    updatedAt: now,
    notices: [],
  };
}

export async function accountUser(userId: string, email?: string) {
  const claim = await readRecord<Claim>("claim", userId);
  const row = await findPlayerByUserId(userId);
  if (row) {
    const player = await getBacklogPlayer(row.pdga_number);
    if (player) {
      return {
        id: userId,
        email: email || "",
        profile: { ...backlogToProfile(player), id: userId, contactEmail: player.contactEmail || email || "" },
      };
    }
  }
  if (claim && claim.status !== "removed") {
    return { id: userId, email: email || claim.email, profile: { ...claim.profile, id: userId } };
  }
  if (!claim) {
    const sponsor = await readRecord<import("@/lib/game/ads").SponsorAccount>("sponsor", userId);
    if (sponsor) {
      const { blankProfile } = await import("@/lib/blankProfile");
      return {
        id: userId,
        email: email || sponsor.email,
        sponsor: true,
        profile: { ...blankProfile(), id: userId, name: sponsor.business, contactEmail: sponsor.email, hasProfile: false },
      };
    }
  }
  return null;
}

export async function patchPlayer(
  pdgaNumber: string,
  changes: Partial<BacklogPlayer>,
  options: { removeOwner?: boolean; expectedOwner?: string | null } = {},
) {
  const rows = await supabaseRest<PlayerRow[]>(
    `/rest/v1/players?pdga_number=eq.${encodeURIComponent(pdgaNumber)}&select=*`,
  );
  const row = rows[0];
  if (!row) throw new Error("Player not found.");
  if ("expectedOwner" in options && (row.user_id ?? null) !== options.expectedOwner) {
    throw new Error("The owner of this profile changed. Reload and try again.");
  }
  const now = new Date().toISOString();
  const data = { ...row.data, ...changes, updatedAt: now };
  if (options.removeOwner) delete data.userId;
  const owner = options.removeOwner ? null : changes.userId ?? row.user_id;
  const next = backlogToRow({ ...data, photoUrl: row.data.photoUrl }, owner);
  const condition = row.user_id ? `user_id=eq.${encodeURIComponent(row.user_id)}` : "user_id=is.null";
  const updated = await supabaseRest<PlayerRow[]>(
    `/rest/v1/players?pdga_number=eq.${encodeURIComponent(pdgaNumber)}&${condition}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        user_id: owner,
        email: "contactEmail" in changes ? changes.contactEmail || null : row.email,
        has_profile: "hasProfile" in changes ? Boolean(changes.hasProfile) : row.has_profile,
        data: { ...row.data, ...changes, updatedAt: now, ...(options.removeOwner ? { userId: null } : {}) },
        updated_at: next.updated_at,
      }),
    },
  );
  if (!updated?.length) throw new Error("The profile changed. Reload and try again.");
}

export async function detachPlayer(pdgaNumber: string) {
  await patchPlayer(pdgaNumber, {
    userId: undefined,
    paymentMethods: { ...EMPTY_PAYMENT_METHODS },
    contactEmail: "",
    hasProfile: false,
  }, { removeOwner: true });
}

// Activate profiles from the previous identity-verification flow while keeping their payments private.
export async function activateClaim(claim: Claim) {
  if (claim.status !== "pending" && claim.status !== "rejected") return claim;
  const player = await getBacklogPlayer(claim.pdgaNumber);
  const now = new Date().toISOString();
  if (player?.userId === claim.userId) {
    const existing = normalizePaymentMethods(player.paymentMethods);
    const submitted = normalizePaymentMethods(claim.profile.paymentMethods);
    const methods = PAYMENT_METHODS.some((method) => existing[method]) ? existing : submitted;
    if (PAYMENT_METHODS.some((method) => methods[method])) {
      claim.previousPayments = methods;
      if (!claim.pendingPayment) claim.pendingPayment = { methods, requestedAt: now };
    }
    if (PAYMENT_METHODS.some((method) => existing[method])) {
      await saveClaim(claim);
      await patchPlayer(claim.pdgaNumber, { paymentMethods: { ...EMPTY_PAYMENT_METHODS } }, { expectedOwner: claim.userId });
    }
  } else if (!player?.userId && !claim.recovery && claim.status === "pending") {
    const submitted = normalizePaymentMethods(claim.profile.paymentMethods);
    if (!claim.pendingPayment && PAYMENT_METHODS.some((method) => submitted[method])) {
      claim.pendingPayment = { methods: submitted, requestedAt: now };
    }
    await publishApprovedClaim(claim);
  } else {
    return claim;
  }
  claim.status = "approved";
  await saveClaim(claim);
  return claim;
}

export async function publicPlayers(players: BacklogPlayer[]): Promise<PlayerProfile[]> {
  if (!players.length) return [];
  const claims = await listRecords<Claim>("claim");
  const reports = await listRecords<Report>("report");
  const byUser = new Map(claims.map((claim) => [claim.userId, claim]));
  return players.map((player) => {
    const profile = backlogToProfile(player);
    const claim = player.userId ? byUser.get(player.userId) : undefined;
    const verified = Boolean(
      player.userId &&
        (claim
          ? claim.status === "approved" && claim.pdgaNumber === player.pdgaNumber
          : isAdminUser(player.userId)),
    );
    const disputed = reports.some(
      (report) => report.status === "open" && report.kind === "dispute" && report.pdgaNumber === player.pdgaNumber,
    );
    return {
      ...profile,
      verified: false,
      contactEmail: player.hasProfile && claim?.status !== "frozen" ? profile.contactEmail : "",
      paymentMethods: player.hasProfile && verified && !disputed ? profile.paymentMethods : undefined,
    };
  });
}

export async function duplicatePayments(pdgaNumber: string, methods?: Partial<PaymentMethods> | null) {
  const normalized = normalizePaymentMethods(methods);
  const entries = PAYMENT_METHODS.filter((method) => normalized[method]).map(
    (method) => [method, normalized[method].toLowerCase()] as const,
  );
  if (!entries.length) return [];
  const rows = await supabaseRest<Array<{ pdga_number: string; paymentMethods: PaymentMethods | null }>>(
    "/rest/v1/players?data->paymentMethods=not.is.null&select=pdga_number,paymentMethods:data->paymentMethods&limit=1000",
  );
  const claims = await listRecords<Claim>("claim");
  const candidates = [
    ...rows.map((row) => ({ pdgaNumber: row.pdga_number, methods: row.paymentMethods })),
    ...claims.map((claim) => ({ pdgaNumber: claim.pdgaNumber, methods: claim.pendingPayment?.methods })),
  ];
  const found = new Set<string>();
  for (const candidate of candidates) {
    if (candidate.pdgaNumber === pdgaNumber || !candidate.methods) continue;
    const other = normalizePaymentMethods(candidate.methods);
    if (entries.some(([method, value]) => other[method].toLowerCase() === value)) found.add(candidate.pdgaNumber);
  }
  return [...found];
}

export async function publishApprovedClaim(claim: Claim) {
  const current = await getBacklogPlayer(claim.pdgaNumber);
  let slug = current?.slug || claim.profile.slug || `player-${claim.pdgaNumber}`;
  if (!current) {
    const taken = await getBacklogBySlug(slug);
    if (taken) slug = `${slug}-${claim.pdgaNumber}`;
  }
  const profile: PlayerProfile = {
    ...claim.profile,
    id: claim.userId,
    pdgaNumber: claim.pdgaNumber,
    slug,
    contactEmail: claim.email,
    paymentMethods: { ...EMPTY_PAYMENT_METHODS },
    featured: Boolean(current?.featured),
    isUserProfile: true,
    hasProfile: claim.profile.hasProfile === true,
  };
  const saved = await publishProfile(profile, claim.userId);
  if (!saved) throw new Error("Could not publish the approved profile.");
  await patchPlayer(claim.pdgaNumber, { paymentMethods: { ...EMPTY_PAYMENT_METHODS }, contactEmail: claim.email });
}
