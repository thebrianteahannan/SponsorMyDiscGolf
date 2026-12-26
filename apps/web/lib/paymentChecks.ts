import { Resolver } from "node:dns/promises";
import type { BacklogPlayer } from "@/lib/playerBacklog";
import { normalizePaymentMethods, paymentLabel } from "@/lib/payments";
import { isAdminUser, listRecords, type Audit, type Claim, type Report } from "@/lib/securityStore";
import { supabaseRest } from "@/lib/supabaseRest";
import { PAYMENT_METHODS, type PaymentMethods } from "@/lib/types";

export type PaymentCheck = {
  status: "pass" | "warning" | "fail" | "info";
  label: string;
  detail: string;
};

export type PaymentAssessment = {
  score: number;
  level: "likely" | "uncertain" | "suspicious";
  checks: PaymentCheck[];
};

type PaymentRow = { pdga_number: string; paymentMethods: PaymentMethods | null };

const disposableDomains = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "10minutemail.com", "tempmail.com",
  "temp-mail.org", "yopmail.com", "throwawaymail.com", "sharklasers.com", "getnada.com",
  "disposablemail.com", "maildrop.cc", "trashmail.com", "fakeinbox.com", "mintemail.com",
  "mohmal.com", "emailondeck.com", "tempail.com", "dispostable.com", "mailnesia.com",
]);

function clean(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function localPart(value: string) {
  return value.includes("@") ? value.split("@")[0] : value;
}

function canonicalEmail(value: string) {
  const email = value.trim().toLowerCase();
  const [local, domain] = email.split("@");
  if (!domain) return email;
  const base = local.split("+")[0];
  if (domain === "gmail.com" || domain === "googlemail.com") return `${base.replace(/\./g, "")}@gmail.com`;
  return `${base}@${domain}`;
}

function canonicalPayment(value: string) {
  const trimmed = value.trim().toLowerCase();
  if (trimmed.includes("@")) return canonicalEmail(trimmed);
  if (/^[+\d\s().-]+$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, "");
    return digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  }
  return clean(trimmed);
}

function socialHandle(url: string) {
  try {
    const parsed = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    const parts = parsed.pathname.split("/").filter(Boolean);
    return clean(parts[parts.length - 1] || "");
  } catch {
    return "";
  }
}

function nameMatch(value: string, name: string): "strong" | "partial" | "none" {
  const text = clean(localPart(value));
  const parts = name.split(/\s+/).map(clean).filter((part) => part.length > 1);
  if (!text || !parts.length) return "none";
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (parts.length > 1) {
    const full = [
      first + last,
      last + first,
      first[0] + last,
      first + last[0],
    ];
    if (full.some((candidate) => candidate.length >= 4 && text.includes(candidate))) return "strong";
    // First initial, middle initial, and last name, such as bthannan for Brian Hannan.
    if (last.length >= 3 && text.startsWith(first[0]) && text.slice(2).replace(/\d+$/, "") === last) return "strong";
  } else if (first.length >= 4 && text.includes(first)) {
    return "strong";
  }
  if (parts.some((part) => part.length >= 3 && text.includes(part))) return "partial";
  return "none";
}

function validPayment(method: (typeof PAYMENT_METHODS)[number], value: string) {
  if (method !== "zelle") return /^[A-Za-z0-9._-]{2,100}$/.test(value);
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return true;
  const digits = value.replace(/\D/g, "");
  return /^[+\d\s().-]+$/.test(value) && (digits.length === 10 || (digits.length === 11 && digits.startsWith("1")));
}

async function emailDomainStatus(email: string): Promise<"ok" | "missing" | "unknown"> {
  const domain = email.split("@")[1];
  if (!domain) return "missing";
  const resolver = new Resolver({ timeout: 1500, tries: 1 });
  try {
    const records = await resolver.resolveMx(domain);
    return records.length ? "ok" : "missing";
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOTFOUND") return "missing";
    if (code === "ENODATA") {
      try {
        await resolver.resolve4(domain);
        return "ok";
      } catch {
        return "unknown";
      }
    }
    return "unknown";
  }
}

export async function loadPaymentCheckContext() {
  const rows: PaymentRow[] = [];
  for (let offset = 0; ; offset += 1000) {
    const page = await supabaseRest<PaymentRow[]>(
      `/rest/v1/players?data->paymentMethods=not.is.null&select=pdga_number,paymentMethods:data->paymentMethods&order=pdga_number.asc&limit=1000&offset=${offset}`,
    );
    rows.push(...(page ?? []));
    if (!page || page.length < 1000) break;
  }
  const [claims, reports, logs] = await Promise.all([
    listRecords<Claim>("claim"),
    listRecords<Report>("report"),
    listRecords<Audit>("audit"),
  ]);
  return { rows, claims, reports, logs };
}

export async function checkPayment(
  claim: Claim,
  player: BacklogPlayer | null,
  context: Awaited<ReturnType<typeof loadPaymentCheckContext>>,
): Promise<PaymentAssessment | null> {
  const pending = claim.pendingPayment;
  if (!pending) return null;
  const methods = normalizePaymentMethods(pending.methods);
  const checks: PaymentCheck[] = [];
  let score = 50;
  let critical = false;
  const add = (status: PaymentCheck["status"], label: string, detail: string, points = 0) => {
    checks.push({ status, label, detail });
    score += points;
  };

  const name = claim.knownName || player?.name || claim.profile.name;
  const knownSocials = Object.entries(claim.knownSocials ?? {}).filter(([, url]) => Boolean(url));
  const socialHandles = knownSocials.map(([, url]) => socialHandle(url)).filter((handle) => handle.length >= 3);
  const current = player?.userId === claim.userId ? normalizePaymentMethods(player.paymentMethods) : normalizePaymentMethods();
  const submitted = PAYMENT_METHODS.filter((method) => methods[method]);

  if (claim.knownPdga === false) {
    add("info", "PDGA record", "This PDGA number was not in the site's player directory when the account was created.");
  } else if (claim.knownPdga) {
    add("pass", "PDGA record", `PDGA #${claim.pdgaNumber} was already in the player directory as ${name}.`, 3);
  }

  if (player && clean(player.name) !== clean(name)) {
    add("warning", "Profile name", `The profile name is ${player.name}; the previously recorded name was ${name}.`, -15);
  } else if (claim.knownName) {
    add("pass", "Profile name", `The profile name matches the previously recorded name, ${name}.`, 3);
  }
  if (player && claim.knownHometown && player.hometown && clean(player.hometown) !== clean(claim.knownHometown)) {
    add("warning", "Location", `The profile location is ${player.hometown}; the previously recorded location was ${claim.knownHometown}.`, -8);
  }

  const email = claim.email.trim().toLowerCase();
  const domain = email.split("@")[1] || "";
  if (claim.knownEmail) {
    if (canonicalEmail(claim.knownEmail) === canonicalEmail(email)) {
      add("pass", "Previously recorded email", "The account email matches the contact email recorded before this account was created.", claim.emailVerified ? 20 : 10);
    } else {
      add("warning", "Previously recorded email", `The account uses ${email}; the previously recorded contact email was ${claim.knownEmail}.`, -12);
    }
  }
  const emailName = nameMatch(email, name);
  if (emailName === "strong") add("pass", "Account email and player name", "The account email contains the player's name.", 5);
  else if (emailName === "partial") add("pass", "Account email and player name", "The account email contains part of the player's name.", 3);
  else add("info", "Account email and player name", "The account email does not resemble the player's name.");

  if (disposableDomains.has(domain)) {
    add("fail", "Disposable email", `The account uses a disposable email service (${domain}).`, -30);
  } else {
    const mail = await emailDomainStatus(email);
    if (mail === "missing") add("fail", "Email domain", `The domain ${domain} does not appear to receive email.`, -25);
    else if (mail === "ok") add("pass", "Email domain", `The domain ${domain} can receive email.`, 2);
    else add("info", "Email domain", `Could not check whether ${domain} can receive email.`);
  }

  let paymentPoints = 0;
  for (const method of submitted) {
    const value = methods[method];
    const label = paymentLabel(method);
    const canonical = canonicalPayment(value);
    if (!validPayment(method, value) || /^(test|testing|example|none|null|unknown|payment|username|asdf|qwerty)$/i.test(value)) {
      add("fail", `${label} format`, `${value} does not look like a valid ${label} payment detail.`, -20);
      continue;
    }

    const duplicates = new Set<string>();
    const rejectedElsewhere = new Set<string>();
    const matches = (other?: Partial<PaymentMethods> | null) => {
      if (!other) return false;
      const normalized = normalizePaymentMethods(other);
      return PAYMENT_METHODS.some((key) => {
        if (!normalized[key]) return false;
        const candidate = canonicalPayment(normalized[key]);
        return Boolean(candidate && candidate === canonical && (key === method || value.includes("@") || normalized[key].includes("@") || candidate.length >= 5));
      });
    };
    for (const row of context.rows) {
      if (row.pdga_number !== claim.pdgaNumber && matches(row.paymentMethods)) duplicates.add(row.pdga_number);
    }
    for (const other of context.claims) {
      if (other.userId === claim.userId) continue;
      if (other.pdgaNumber !== claim.pdgaNumber && matches(other.pendingPayment?.methods)) duplicates.add(other.pdgaNumber);
      for (const history of other.paymentHistory ?? []) {
        if (history.outcome === "rejected" && matches(history.methods)) {
          rejectedElsewhere.add(other.pdgaNumber);
        }
      }
    }
    if (duplicates.size) {
      critical = true;
      add("fail", `${label} used by another player`, `${value} is also associated with PDGA ${[...duplicates].join(", ")}.`, -45);
    }
    if (rejectedElsewhere.size) {
      const alreadyFlagged = checks.some((check) => check.label.includes("in a rejected request"));
      add("warning", `${label} in a rejected request`, `${value} was previously rejected for PDGA ${[...rejectedElsewhere].join(", ")}.`, alreadyFlagged ? 0 : -10);
    }

    const handle = clean(localPart(value));
    const match = nameMatch(value, name);
    const knownEmailMatch = Boolean(claim.knownEmail && (
      canonicalEmail(value) === canonicalEmail(claim.knownEmail) ||
      (handle.length >= 4 && handle === clean(localPart(claim.knownEmail)))
    ));
    const socialMatch = socialHandles.some((social) => social === handle);
    const guardianMatch = Boolean(claim.junior && claim.guardian && (
      canonicalEmail(value) === canonicalEmail(claim.guardian.email) ||
      nameMatch(value, claim.guardian.name) === "strong"
    ));

    let points = 0;
    const reasons: string[] = [];
    if (knownEmailMatch) {
      points += 20;
      reasons.push("matches the player's previously recorded email");
    }
    if (socialMatch) {
      points += 18;
      reasons.push("matches a social account linked before this user signed up");
    }
    if (match === "strong") {
      points += 15;
      reasons.push(`resembles the player name ${name}`);
    } else if (match === "partial") {
      points += 7;
      reasons.push(`contains part of the player name ${name}`);
    }
    if (guardianMatch) {
      points += 8;
      reasons.push("matches the parent or guardian details provided");
    }
    if (canonicalEmail(value) === canonicalEmail(email) || (handle.length >= 4 && handle === clean(localPart(email)))) {
      points += 3;
      reasons.push("matches the account email");
    }

    if (reasons.length) {
      add(points >= 10 ? "pass" : "info", `${label} recipient`, `${value} ${reasons.join("; ")}.`);
    } else {
      add("warning", `${label} recipient`, `${value} could not be connected to the player's name, previously recorded email, or previously linked social accounts.`);
      points -= 10;
    }
    paymentPoints += points;
  }
  if (submitted.length) score += Math.round(paymentPoints / submitted.length);
  if (submitted.length && !checks.some((check) => check.label.includes("used by another player") || check.label.includes("in a rejected request"))) {
    add("pass", "Shared payment details", "These payment details were not found on another player's account.", 3);
  }

  const changed = PAYMENT_METHODS.filter((method) => current[method] && methods[method] && canonicalPayment(current[method]) !== canonicalPayment(methods[method]));
  if (changed.length) {
    add("warning", "Replaces approved payment details", `This request replaces the approved ${changed.map(paymentLabel).join(", ")} details.`, -8);
  }

  const changedSocials = knownSocials.filter(([network, url]) => {
    const now = player?.socials?.[network as keyof NonNullable<BacklogPlayer["socials"]>] || "";
    return socialHandle(now) !== socialHandle(url);
  });
  if (changedSocials.length) {
    add("warning", "Social accounts changed", `Previously linked ${changedSocials.map(([network]) => network).join(", ")} accounts were changed or removed.`, -10);
  }

  const ageHours = (Date.parse(pending.requestedAt) - Date.parse(claim.createdAt)) / 3600000;
  if (ageHours >= 24 * 14) {
    add("pass", "Account age", `The account was ${Math.floor(ageHours / 24)} days old when these payment details were submitted.`, 5);
  }

  const weekAgo = Date.now() - 7 * 24 * 3600000;
  const recentChanges = context.logs.filter((log) => log.actor === claim.userId && log.action === "Payment change requested" && Date.parse(log.at) >= weekAgo).length;
  if (recentChanges >= 3) {
    add("warning", "Frequent payment changes", `${recentChanges} payment changes were submitted in the past 7 days.`, -15);
  }

  const rejected = (claim.paymentHistory ?? []).filter((item) => item.outcome === "rejected");
  if (rejected.length) {
    add("warning", "Previously rejected payments", `${rejected.length} previous payment request${rejected.length === 1 ? " was" : "s were"} rejected for this account.`, -20);
  }

  const reports = context.reports.filter((report) => report.pdgaNumber === claim.pdgaNumber && report.status === "open");
  if (reports.length) {
    const dispute = reports.some((report) => report.kind === "dispute");
    add(dispute ? "fail" : "warning", "Open reports", `${reports.length} open report${reports.length === 1 ? "" : "s"} for this player${dispute ? ", including an ownership dispute" : ""}.`, dispute ? -35 : -20);
  }

  const networks = new Set([claim.signupNetwork, pending.network].filter(Boolean));
  const related = context.claims.filter((other) =>
    other.userId !== claim.userId &&
    other.pdgaNumber !== claim.pdgaNumber &&
    [other.signupNetwork, other.pendingPayment?.network].some((network) => network && networks.has(network)),
  );
  if (related.length) {
    add("info", "Shared network", `Other player accounts were created or submitted payments from the same network: PDGA ${related.map((other) => other.pdgaNumber).join(", ")}. Shared networks can be legitimate.`, -3);
  }

  const similarAccounts = context.claims.filter((other) =>
    other.userId !== claim.userId && other.pdgaNumber !== claim.pdgaNumber && canonicalEmail(other.email) === canonicalEmail(email) &&
    !(isAdminUser(claim.userId) && isAdminUser(other.userId)),
  );
  if (similarAccounts.length) {
    add("warning", "Related account emails", `The same email inbox appears to be used by PDGA ${similarAccounts.map((other) => other.pdgaNumber).join(", ")}.`, -10);
  }

  if (claim.junior) {
    add("info", "Junior player", claim.guardian ? `Parent or guardian provided: ${claim.guardian.name} (${claim.guardian.email}).` : "No parent or guardian details were provided.");
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  if (critical) score = Math.min(score, 25);
  return {
    score,
    level: score >= 70 ? "likely" : score >= 40 ? "uncertain" : "suspicious",
    checks,
  };
}
