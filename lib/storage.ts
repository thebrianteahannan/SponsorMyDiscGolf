import { hashPassword } from "@/lib/auth";
import { SEED_PLAYERS } from "@/lib/seed";
import { sponsorScore } from "@/lib/sponsorScore";
import { normalizePaymentMethods } from "@/lib/payments";
import type {
  ContactInquiry,
  PlayerFilters,
  PlayerProfile,
  UserAccount,
} from "@/lib/types";

const PLAYERS_KEY = "smdg-players-v4";
const USERS_KEY = "smdg-users";
const SESSION_KEY = "smdg-session";
const INQUIRIES_KEY = "smdg-inquiries";

function readJson<T>(key: string, fallback: T): T {
  const raw = window.localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function ensureSeeded() {
  const existing = window.localStorage.getItem(PLAYERS_KEY);
  if (!existing) {
    writeJson(PLAYERS_KEY, SEED_PLAYERS);
  }
}

function withPaymentMethods(profile: PlayerProfile): PlayerProfile {
  return { ...profile, paymentMethods: normalizePaymentMethods(profile.paymentMethods) };
}

export function getUsers(): UserAccount[] {
  ensureSeeded();
  return readJson<UserAccount[]>(USERS_KEY, []).map((user) => ({
    ...user,
    profile: withPaymentMethods(user.profile),
  }));
}

function saveUsers(users: UserAccount[]) {
  writeJson(USERS_KEY, users);
}

export function getCurrentUser(): UserAccount | null {
  const sessionId = window.localStorage.getItem(SESSION_KEY);
  if (!sessionId) return null;
  return getUsers().find((user) => user.id === sessionId) ?? null;
}

export function getUserProfile(): PlayerProfile | null {
  return getCurrentUser()?.profile ?? null;
}

export function getPlayers(): PlayerProfile[] {
  ensureSeeded();
  const seeded = readJson<PlayerProfile[]>(PLAYERS_KEY, SEED_PLAYERS).map(withPaymentMethods);
  const userProfiles = getUsers().map((user) => user.profile);
  const userSlugs = new Set(userProfiles.map((profile) => profile.slug));
  return [...userProfiles, ...seeded.filter((player) => !userSlugs.has(player.slug))];
}

export function getPlayerBySlug(slug: string): PlayerProfile | null {
  return getPlayers().find((player) => player.slug === slug) ?? null;
}

export function getFeaturedPlayers(): PlayerProfile[] {
  return getPlayers().filter((player) => player.featured);
}

export function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export function uniqueSlug(name: string, currentSlug?: string) {
  const base = slugify(name) || "player";
  const taken = new Set(
    getPlayers()
      .filter((player) => player.slug !== currentSlug)
      .map((player) => player.slug),
  );
  if (!taken.has(base)) return base;
  let index = 2;
  while (taken.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

export function emailTaken(email: string, currentUserId?: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return getUsers().some(
    (user) => user.email === normalized && user.id !== currentUserId,
  );
}

export async function registerUser(email: string, password: string, profile: PlayerProfile) {
  const normalized = email.trim().toLowerCase();
  const loginId = normalized || profile.pdgaNumber.replace(/\D/g, "");
  if (!loginId) {
    throw new Error("Add a contact email or PDGA number so you can log in later.");
  }
  if (emailTaken(loginId)) {
    throw new Error("An account with that email already exists. Log in instead.");
  }

  const user: UserAccount = {
    id: crypto.randomUUID(),
    email: loginId,
    passwordHash: await hashPassword(password),
    profile: { ...profile, contactEmail: normalized, isUserProfile: true },
  };
  user.profile.id = user.id;
  saveUsers([user, ...getUsers()]);
  window.localStorage.setItem(SESSION_KEY, user.id);
  return user;
}

export async function loginUser(email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  const passwordHash = await hashPassword(password);
  const user = getUsers().find(
    (account) =>
      account.passwordHash === passwordHash &&
      (account.email === normalized || account.profile.pdgaNumber === normalized),
  );
  if (!user) {
    throw new Error("Email or password is incorrect.");
  }
  window.localStorage.setItem(SESSION_KEY, user.id);
  return user;
}

export function logoutUser() {
  window.localStorage.removeItem(SESSION_KEY);
}

export function saveUserProfile(profile: PlayerProfile) {
  const current = getCurrentUser();
  if (!current) {
    throw new Error("Log in to save your profile.");
  }

  const users = getUsers().map((user) =>
    user.id === current.id
      ? {
          ...user,
          email: profile.contactEmail.trim().toLowerCase() || user.email,
          profile: { ...profile, id: current.id, isUserProfile: true },
        }
      : user,
  );
  saveUsers(users);
}

export function filterPlayers(players: PlayerProfile[], filters: PlayerFilters) {
  const query = filters.query.trim().toLowerCase();
  const location = filters.location.trim().toLowerCase();
  const minRating = Number(filters.minRating);
  const minTournaments = Number(filters.minTournaments);

  return players
    .filter((player) => {
      const haystack = `${player.name} ${player.hometown} ${player.bio}`.toLowerCase();
      if (query && !haystack.includes(query)) return false;
      if (filters.division && player.division !== filters.division) return false;
      if (location && !player.hometown.toLowerCase().includes(location)) return false;
      if (filters.minRating && player.rating < minRating) return false;
      if (filters.minTournaments && player.tournamentsPlayedThisYear < minTournaments) {
        return false;
      }
      return true;
    })
    .sort((a, b) => sponsorScore(b).total - sponsorScore(a).total || b.rating - a.rating);
}

export function saveInquiry(inquiry: ContactInquiry) {
  const existing = readJson<ContactInquiry[]>(INQUIRIES_KEY, []);
  writeJson(INQUIRIES_KEY, [inquiry, ...existing]);
}

export function getInquiries(): ContactInquiry[] {
  return readJson<ContactInquiry[]>(INQUIRIES_KEY, []);
}

export function getInquiriesForPlayer(playerId: string) {
  return getInquiries().filter((inquiry) => inquiry.playerId === playerId);
}
