import { sponsorScore } from "@/lib/sponsorScore";
import { locationRegion, normalizeCity } from "@/lib/regions";
import { US_STATES } from "@/lib/usStates";
import { normalizePaymentMethods } from "@/lib/payments";
import type { ContactInquiry, PlayerFilters, PlayerProfile, UserAccount } from "@/lib/types";

const SESSION_KEY = "smdg-supabase-session";
const REFRESH_KEY = "smdg-supabase-refresh";
const USER_KEY = "smdg-supabase-user";

function readJson<T>(key: string): T | null {
  const raw = window.localStorage.getItem(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function saveSession(user: UserAccount, accessToken: string, refreshToken?: string) {
  window.localStorage.setItem(SESSION_KEY, accessToken);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
  if (refreshToken) window.localStorage.setItem(REFRESH_KEY, refreshToken);
  window.dispatchEvent(new Event("smdg-user"));
}

export function getAccessToken() {
  return window.localStorage.getItem(SESSION_KEY) ?? "";
}

export function getRefreshToken() {
  return window.localStorage.getItem(REFRESH_KEY) ?? "";
}

export function ensureSeeded() {
  window.localStorage.removeItem("smdg-players-v4");
  window.localStorage.removeItem("smdg-users");
  window.localStorage.removeItem("smdg-session");
}

export function getCurrentUser(): UserAccount | null {
  ensureSeeded();
  const user = readJson<UserAccount>(USER_KEY);
  if (!user) return null;
  return { ...user, profile: { ...user.profile, paymentMethods: normalizePaymentMethods(user.profile.paymentMethods) } };
}

async function renewSession() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  const response = await fetch("/api/auth/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error("Could not refresh the login.");
  const data = (await response.json()) as { user?: UserAccount | null; session?: { access_token?: string; refresh_token?: string } };
  if (!data.user || !data.session?.access_token) return null;
  saveSession(data.user, data.session.access_token, data.session.refresh_token || refreshToken);
  return data.user;
}

export async function refreshCurrentUser() {
  const token = getAccessToken();
  if (!token) {
    if (!getRefreshToken()) return getCurrentUser();
    try {
      return (await renewSession()) ?? (logoutUser(), null);
    } catch {
      return getCurrentUser();
    }
  }
  try {
    const response = await fetch("/api/auth/me", { headers: { Authorization: `Bearer ${token}` } });
    if (response.ok) {
      const data = (await response.json()) as { user?: UserAccount | null };
      if (data.user) {
        const latestToken = getAccessToken();
        if (!latestToken) return getCurrentUser();
        saveSession(data.user, latestToken);
        return data.user;
      }
    } else if (response.status >= 500) {
      return getCurrentUser();
    }
  } catch {
    return getCurrentUser();
  }
  try {
    const renewed = await renewSession();
    if (renewed) return renewed;
  } catch {
    return getCurrentUser();
  }
  logoutUser();
  return null;
}

export function getUserProfile(): PlayerProfile | null {
  return getCurrentUser()?.profile ?? null;
}

export function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export async function uniqueSlug(name: string, currentSlug?: string) {
  const base = slugify(name) || "player";
  if (currentSlug) return currentSlug;
  const response = await fetch(`/api/players?slug=${encodeURIComponent(base)}&taken=1`);
  const data = (await response.json()) as { taken?: boolean };
  if (!data.taken) return base;
  return `${base}-${Date.now().toString().slice(-4)}`;
}

export async function emailTaken(email: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  const response = await fetch(`/api/auth/email?email=${encodeURIComponent(normalized)}`);
  const data = (await response.json()) as { taken?: boolean };
  return Boolean(data.taken);
}

export type RegistrationOptions = {
  recovery?: boolean;
  junior?: boolean;
  guardian?: { name: string; email: string };
};

export class AuthFlowError extends Error {
  constructor(message: string, public details: { mfaRequired?: boolean; confirmationRequired?: boolean; claimed?: boolean; email?: string }) {
    super(message);
  }
}

export async function registerUser(email: string, password: string, profile: PlayerProfile, options: RegistrationOptions = {}) {
  const response = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, profile, ...options }),
  });
  const data = (await response.json()) as { user?: UserAccount; session?: { access_token?: string; refresh_token?: string }; error?: string; claimed?: boolean };
  if (!response.ok || !data.user || !data.session?.access_token) {
    throw new AuthFlowError(data.error ?? "Could not create that account.", { claimed: data.claimed });
  }
  saveSession(data.user, data.session.access_token, data.session.refresh_token);
  return data.user;
}

export function storeVerifiedSession(user: UserAccount, token: string, refreshToken?: string) {
  saveSession(user, token, refreshToken);
}

export function updateAccessToken(token: string) {
  window.localStorage.setItem(SESSION_KEY, token);
}

export async function loginUser(email: string, password: string, code?: string) {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login: email, password, code }),
  });
  const data = (await response.json().catch(() => {
    throw new Error("Login is temporarily unavailable. Please try again later.");
  })) as {
    user?: UserAccount;
    session?: { access_token?: string; refresh_token?: string };
    error?: string;
    mfaRequired?: boolean;
    confirmationRequired?: boolean;
    email?: string;
  };
  if (data.mfaRequired || data.confirmationRequired) {
    throw new AuthFlowError(data.error ?? "", {
      mfaRequired: data.mfaRequired,
      confirmationRequired: data.confirmationRequired,
      email: data.email,
    });
  }
  if (!response.ok || !data.user || !data.session?.access_token) {
    throw new Error(data.error ?? "Email or password is incorrect.");
  }
  saveSession(data.user, data.session.access_token, data.session.refresh_token);
  return data.user;
}

export function logoutUser() {
  window.localStorage.removeItem(SESSION_KEY);
  window.localStorage.removeItem(REFRESH_KEY);
  window.localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event("smdg-user"));
}

export async function saveUserProfile(profile: PlayerProfile) {
  const token = getAccessToken();
  if (!token) throw new Error("Log in to save your profile.");
  const response = await fetch("/api/profiles", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ profile }),
  });
  const data = (await response.json()) as { error?: string; profile?: PlayerProfile };
  if (!response.ok) throw new Error(data.error ?? "Could not save your profile.");
  const current = getCurrentUser();
  if (current) saveSession({ ...current, profile: data.profile ?? profile }, token);
}

export function hometownParts(hometown: string) {
  const trimmed = hometown.trim();
  if (!trimmed) return { city: "", state: "" };
  const parts = trimmed.split(",").map((part) => part.trim()).filter(Boolean);
  const stateFrom = (value: string) => {
    const match = US_STATES.find(
      (state) => state.abbr.toLowerCase() === value.toLowerCase() || state.name.toLowerCase() === value.toLowerCase(),
    );
    return match?.abbr ?? (/^[a-z]{2}$/i.test(value) ? value.toUpperCase() : "");
  };
  if (parts.length === 1) {
    return { city: stateFrom(parts[0]) ? "" : parts[0], state: stateFrom(parts[0]) };
  }
  const stateRaw = parts[parts.length - 1] ?? "";
  return {
    city: parts.slice(0, -1).join(", "),
    state: stateFrom(stateRaw) || stateRaw.toUpperCase(),
  };
}

export function filterPlayers(players: PlayerProfile[], filters: PlayerFilters) {
  const query = filters.query.trim().toLowerCase();
  const location = filters.location.trim().toLowerCase();
  const city = filters.city.trim().toLowerCase();
  const state = filters.state.trim().toUpperCase();
  const minRating = Number(filters.minRating);
  const minTournaments = Number(filters.minTournaments);

  return players
    .filter((player) => {
      const haystack = `${player.name} ${player.hometown} ${player.bio} ${player.pdgaNumber}`.toLowerCase();
      const place = hometownParts(player.hometown);
      const region = filters.region || location || query ? locationRegion(player.hometown, player.region) : null;
      const regionName = region && !region.id.endsWith("-other") ? region.name.toLowerCase() : "";
      if (query && !haystack.includes(query) && !regionName.includes(query)) return false;
      if (filters.division && player.division !== filters.division) return false;
      if (location && !player.hometown.toLowerCase().includes(location) && !regionName.includes(location)) return false;
      if (filters.region && region?.id !== filters.region) return false;
      if (city && place.city.toLowerCase() !== city && !(normalizeCity(place.city) === normalizeCity(city))) return false;
      if (state && place.state !== state) return false;
      if (filters.minRating && player.rating < minRating) return false;
      if (filters.minTournaments && player.tournamentsPlayedThisYear < minTournaments) {
        return false;
      }
      return true;
    })
    .sort((a, b) => sponsorScore(b).total - sponsorScore(a).total || b.rating - a.rating);
}

export async function saveInquiry(inquiry: ContactInquiry) {
  const response = await fetch("/api/inquiries", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(inquiry),
  });
  const data = (await response.json()) as { error?: string };
  if (!response.ok) throw new Error(data.error ?? "Could not send that message.");
}

export async function getInquiriesForPlayer() {
  const token = getAccessToken();
  if (!token) return [];
  const response = await fetch("/api/inquiries", { headers: { Authorization: `Bearer ${token}` } });
  const data = (await response.json()) as { inquiries?: ContactInquiry[] };
  return data.inquiries ?? [];
}
