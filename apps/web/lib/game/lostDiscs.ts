import type { LostDisc } from "./stuckDisc";

const KEY = "smdg-lost-discs";
const GUEST = "smdg-lost-guest";
const NOTES = "smdg-lost-notes";

export type DiscNote = { id: string; text: string };

function read<T>(key: string): T[] {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(data) ? data as T[] : [];
  } catch {
    return [];
  }
}

function write(key: string, items: unknown[]) {
  try {
    if (items.length) window.localStorage.setItem(key, JSON.stringify(items));
    else window.localStorage.removeItem(key);
  } catch {
    // The shared list still works when this browser cannot store a copy.
  }
}

export function guestId() {
  if (typeof window === "undefined") return "";
  try {
    const saved = window.localStorage.getItem(GUEST);
    if (saved) return saved;
    const id = `guest-${crypto.randomUUID()}`;
    window.localStorage.setItem(GUEST, id);
    return id;
  } catch {
    return `guest-${crypto.randomUUID()}`;
  }
}

export function ownerId(userId: string | null) {
  return userId ?? guestId();
}

function localDiscs(holeId: string) {
  return read<LostDisc>(KEY).filter((d) => d.holeId === holeId);
}

function remember(disc: LostDisc) {
  write(KEY, [...read<LostDisc>(KEY).filter((d) => d.id !== disc.id), disc].slice(-80));
}

function forget(id: string) {
  write(KEY, read<LostDisc>(KEY).filter((d) => d.id !== id));
}

export async function loadLostDiscs(holeId: string): Promise<LostDisc[]> {
  const local = localDiscs(holeId);
  try {
    const response = await fetch(`/api/game/lost-discs?hole=${encodeURIComponent(holeId)}`);
    if (!response.ok) return local;
    const data = await response.json() as { discs?: LostDisc[] };
    const discs = Array.isArray(data.discs) ? data.discs : [];
    const ids = new Set(discs.map((d) => d.id));
    write(KEY, [...read<LostDisc>(KEY).filter((d) => d.holeId !== holeId || ids.has(d.id)), ...discs.filter((d) => !local.some((item) => item.id === d.id))]);
    return discs;
  } catch {
    return local;
  }
}

export async function leaveLostDisc(disc: LostDisc) {
  remember(disc);
  try {
    await fetch("/api/game/lost-discs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(disc) });
  } catch {
    // It stays in this browser until the next successful save.
  }
}

export async function takeLostDisc(disc: LostDisc, finder: { id: string; name: string }) {
  forget(disc.id);
  try {
    const response = await fetch("/api/game/lost-discs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: disc.id, finderId: finder.id, finderName: finder.name }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function loadDiscNotes(owner: string): Promise<DiscNote[]> {
  const local = read<DiscNote>(NOTES);
  try {
    const response = await fetch(`/api/game/lost-discs?owner=${encodeURIComponent(owner)}`);
    if (!response.ok) return local;
    const data = await response.json() as { notes?: DiscNote[] };
    const notes = Array.isArray(data.notes) ? data.notes : [];
    write(NOTES, notes);
    return notes;
  } catch {
    return local;
  }
}

export async function clearDiscNotes(owner: string) {
  write(NOTES, []);
  try {
    await fetch(`/api/game/lost-discs?owner=${encodeURIComponent(owner)}`, { method: "DELETE" });
  } catch {
    // The next load can clear them once the notice has been seen.
  }
}
