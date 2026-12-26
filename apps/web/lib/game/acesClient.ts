import { getAccessToken, getCurrentUser } from "@/lib/storage";
import { parseAce, type Ace } from "./aces";

const GUEST = "smdg-aces-guest";
const pendingKey = (userId: string) => `smdg-aces-pending-${userId}`;

function read(key: string): Ace[] {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(data) ? data.flatMap((item) => {
      const ace = parseAce(item);
      return ace ? [ace] : [];
    }) : [];
  } catch {
    return [];
  }
}

function write(key: string, aces: Ace[]) {
  if (aces.length) window.localStorage.setItem(key, JSON.stringify(aces));
  else window.localStorage.removeItem(key);
}

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.catch(() => undefined);
  return next;
}

async function upload(userId: string, ace: Ace) {
  if (getCurrentUser()?.id !== userId) throw new Error("Your login changed.");
  const response = await fetch("/api/game/aces", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getAccessToken()}`,
    },
    body: JSON.stringify({ ace, userId }),
    keepalive: new TextEncoder().encode(JSON.stringify({ ace, userId })).length < 60000,
  });
  if (!response.ok) throw new Error("Could not save your ace.");
}

async function sync(userId: string) {
  for (const key of [pendingKey(userId), GUEST]) {
    for (const ace of read(key)) {
      await upload(userId, ace);
      write(key, read(key).filter((item) => item.id !== ace.id));
    }
  }
}

export function syncAces(userId: string) {
  return enqueue(() => sync(userId));
}

export async function saveAce(ace: Ace, userId: string | null): Promise<"saved" | "guest"> {
  const key = userId ? pendingKey(userId) : GUEST;
  let stored = false;
  try {
    write(key, [...read(key).filter((item) => item.id !== ace.id), ace]);
    stored = true;
  } catch {
    if (!userId) throw new Error("Could not save your ace in this browser.");
  }
  if (!userId) return "guest";
  await enqueue(async () => {
    if (stored) {
      // An earlier sync may already have uploaded this ace.
      if (read(key).some((item) => item.id === ace.id)) {
        await upload(userId, ace);
        write(key, read(key).filter((item) => item.id !== ace.id));
      }
    } else {
      await upload(userId, ace);
    }
  });
  return "saved";
}
