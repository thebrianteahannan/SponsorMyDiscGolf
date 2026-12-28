import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const PLAYER_CACHE_MS = 24 * 60 * 60 * 1000;

type Row = Record<string, unknown>;
type Entry = { path: string; at: number; data: Row[]; retryAt?: number };
type State = {
  entries: Map<string, Entry>;
  pending: Map<string, Promise<unknown>>;
  loaded: boolean;
  timer?: ReturnType<typeof setTimeout>;
  dirty: Set<string>;
  writes: Array<{ version: number; rows: Row[] }>;
  version: number;
};

const shared = globalThis as typeof globalThis & { __playerQueryCache?: State };
const state: State = (shared.__playerQueryCache ??= {
  entries: new Map(),
  pending: new Map(),
  loaded: false,
  dirty: new Set(),
  writes: [],
  version: 0,
});

function directory() {
  if (process.env.PLAYER_BACKLOG_PATH) {
    return path.join(/* turbopackIgnore: true */ path.dirname(process.env.PLAYER_BACKLOG_PATH), "player-query-cache");
  }
  const cwd = /* turbopackIgnore: true */ process.cwd();
  const root = cwd.endsWith(path.join("apps", "web")) ? path.resolve(cwd, "../..") : cwd;
  return path.join(/* turbopackIgnore: true */ root, "data", "player-query-cache");
}

function keyFor(query: string) {
  return createHash("sha256").update(`${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}:${query}`).digest("hex");
}

function load() {
  if (state.loaded) return;
  state.loaded = true;
  try {
    const dir = directory();
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith(".json")) continue;
      try {
        const entry = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")) as Entry;
        const key = file.slice(0, -5);
        if (Array.isArray(entry.data) && key === keyFor(entry.path)) state.entries.set(key, entry);
        else fs.unlinkSync(path.join(dir, file));
      } catch {
        // Ignore an unreadable cache file and load that query from Supabase.
      }
    }
  } catch {
    // The cache directory is created after the first successful query.
  }
}

function save() {
  if (state.timer) clearTimeout(state.timer);
  state.timer = undefined;
  if (!state.dirty.size) return;
  try {
    const dir = directory();
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    for (const item of state.dirty) {
      const file = path.join(dir, `${item}.json`);
      const entry = state.entries.get(item);
      if (!entry) {
        fs.rmSync(file, { force: true });
        continue;
      }
      const temp = `${file}.${randomUUID()}.tmp`;
      fs.writeFileSync(temp, JSON.stringify(entry), { mode: 0o600 });
      fs.renameSync(temp, file);
    }
    state.dirty.clear();
  } catch (error) {
    console.error("Could not save player cache:", error);
  }
}

function scheduleSave(key: string) {
  state.dirty.add(key);
  if (state.timer) return;
  state.timer = setTimeout(save, 1000);
  state.timer.unref?.();
}

function params(query: string) {
  return new URLSearchParams(query.slice(query.indexOf("?") + 1));
}

export function isCacheablePlayerQuery(query: string, init: RequestInit) {
  if ((init.method ?? "GET").toUpperCase() !== "GET" || !query.startsWith("/rest/v1/players?")) return false;
  const p = params(query);
  // Individual reads remain current for login, account claims, and saving profiles.
  if (p.has("slug") || p.has("user_id") || p.has("email")) return false;
  if (p.get("pdga_number")?.startsWith("eq.")) return false;
  if (p.get("select") === "pdga_number,paymentMethods:data->paymentMethods") return false;
  return p.has("offset") || Boolean(p.get("pdga_number")?.startsWith("in.")) ||
    (p.has("or") && p.get("select") === "*");
}

function group(query: string) {
  return query.replace(/&offset=\d+/, "");
}

function project(row: Row, query: string): Row {
  const select = params(query).get("select") ?? "*";
  if (select === "*") return structuredClone(row);
  const result: Row = {};
  const data = (row.data ?? {}) as Row;
  for (const field of select.split(",")) {
    const colon = field.indexOf(":");
    const alias = colon >= 0 ? field.slice(0, colon) : field;
    const source = colon >= 0 ? field.slice(colon + 1) : field;
    const match = source.match(/^data(->>?)(.+)$/);
    if (match) {
      const value = data[match[2]];
      result[alias] = value == null ? null : match[1] === "->>" && typeof value !== "string"
        ? typeof value === "object" ? JSON.stringify(value) : String(value)
        : structuredClone(value);
    } else {
      result[alias] = structuredClone(row[source] ?? null);
    }
  }
  return result;
}

function applyWrites(entry: Entry, byId: Map<string, Row>) {
  const publicOnly = params(entry.path).get("has_profile") === "eq.true";
  let changed = false;
  entry.data.forEach((item, index) => {
    const row = byId.get(String(item.pdga_number));
    if (!row) return;
    // Keep a placeholder so removing a hidden profile does not end pagination early.
    entry.data[index] = publicOnly && !row.has_profile
      ? { pdga_number: row.pdga_number, slug: "", user_id: null, email: null, has_profile: false, data: {} }
      : project(row, entry.path);
    changed = true;
  });
  return changed;
}

function rowsById(rows: Row[]) {
  const byId = new Map<string, Row>();
  for (const row of rows) {
    if (row.pdga_number && row.data) byId.set(String(row.pdga_number), row);
  }
  return byId;
}

function addNewPlayers(byId: Map<string, Row>) {
  const groups = new Map<string, Array<[string, Entry]>>();
  for (const pair of state.entries) {
    const g = group(pair[1].path);
    const entries = groups.get(g) ?? [];
    entries.push(pair);
    groups.set(g, entries);
  }

  for (const entries of groups.values()) {
    entries.sort((a, b) => Number(params(a[1].path).get("offset") ?? 0) - Number(params(b[1].path).get("offset") ?? 0));
    const first = entries[0][1];
    const p = params(first.path);
    if (p.get("offset") !== "0" || p.get("order") !== "pdga_number.asc") continue;
    const filters = [...p.keys()].filter((k) => !["select", "order", "limit", "offset"].includes(k));
    const publicOnly = filters.length === 1 && p.get("has_profile") === "eq.true";
    if (filters.length && !publicOnly) continue;

    const existing = new Set<string>();
    for (const [, entry] of entries) {
      for (const row of entry.data) existing.add(String(row.pdga_number));
    }
    const limit = Number(p.get("limit") ?? 1000);
    for (const [id, row] of byId) {
      if (existing.has(id) || (publicOnly && !row.has_profile)) continue;
      const target = entries.find(([, entry]) => entry.data.length < limit);
      if (!target) continue;
      target[1].data.push(project(row, target[1].path));
      scheduleSave(target[0]);
      existing.add(id);
      if (target[1].data.length === limit) {
        const nextOffset = Number(params(target[1].path).get("offset") ?? 0) + limit;
        const nextPath = `${group(target[1].path)}&offset=${nextOffset}`;
        const nextKey = keyFor(nextPath);
        if (!state.entries.has(nextKey)) {
          const next: Entry = { path: nextPath, at: first.at, data: [] };
          state.entries.set(nextKey, next);
          entries.push([nextKey, next]);
          scheduleSave(nextKey);
        }
      }
    }
  }
}

export function updatePlayerQueryCache(rows: unknown) {
  load();
  const list = (Array.isArray(rows) ? rows : [rows]).filter(
    (row): row is Row => Boolean(row && typeof row === "object"),
  );
  if (!list.length) return;
  const byId = rowsById(list);
  state.version += 1;
  if (state.pending.size) {
    state.writes.push({ version: state.version, rows: list });
  }

  for (const [key, entry] of state.entries) {
    if (applyWrites(entry, byId)) scheduleSave(key);
  }
  addNewPlayers(byId);
}

export function playerQueryCachedAt(query: string) {
  load();
  return state.entries.get(keyFor(query))?.at;
}

function prune() {
  const now = Date.now();
  for (const [key, entry] of state.entries) {
    if (now - entry.at > 7 * PLAYER_CACHE_MS) {
      state.entries.delete(key);
      scheduleSave(key);
    }
  }
}

export async function cachedPlayerQuery<T>(query: string, fetcher: () => Promise<T>): Promise<T> {
  load();
  const key = keyFor(query);
  const cached = state.entries.get(key);
  const p = params(query);
  const g = group(query);
  const first = p.has("offset") ? state.entries.get(keyFor(`${g}&offset=0`)) : undefined;
  const now = Date.now();
  const current = cached && now - cached.at < PLAYER_CACHE_MS &&
    (!first || first === cached || (now - first.at < PLAYER_CACHE_MS && cached.at >= first.at));
  if (cached && (current || (cached.retryAt && now < cached.retryAt))) {
    return structuredClone(cached.data) as T;
  }
  const pending = state.pending.get(key);
  if (pending) return structuredClone(await pending) as T;

  const version = state.version;
  const started = Date.now();
  const promise = (async () => {
    try {
      const data = await fetcher();
      if (Array.isArray(data)) {
        const entry: Entry = { path: query, at: started, data: structuredClone(data) as Row[] };
        const concurrent: Row[] = [];
        for (const write of state.writes) {
          if (write.version > version) {
            applyWrites(entry, rowsById(write.rows));
            concurrent.push(...write.rows);
          }
        }
        prune();
        state.entries.set(key, entry);
        scheduleSave(key);
        if (concurrent.length) {
          addNewPlayers(rowsById(concurrent));
          return structuredClone(entry.data) as T;
        }
      }
      return data;
    } catch (error) {
      if (cached) {
        cached.retryAt = Date.now() + 60 * 60 * 1000;
        return structuredClone(cached.data) as T;
      }
      throw error;
    }
  })().finally(() => {
    state.pending.delete(key);
    if (!state.pending.size) state.writes = [];
  });
  state.pending.set(key, promise);
  return structuredClone(await promise) as T;
}
