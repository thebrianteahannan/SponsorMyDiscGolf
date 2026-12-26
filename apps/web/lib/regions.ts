import { REGION_INDEX } from "@/lib/regionIndex";
import { stateAbbrFrom } from "@/lib/usStates";

type StateData = [string, string, string][];
type LoadedState = {
  cities: Map<string, { name: string; region: string }>;
};
type Store = {
  states: Map<string, LoadedState>;
  pending: Map<string, Promise<void>>;
  listeners: Set<() => void>;
  version: number;
};

const root = globalThis as typeof globalThis & { __locationRegions?: Store };
const store: Store = (root.__locationRegions ??= {
  states: new Map(),
  pending: new Map(),
  listeners: new Set(),
  version: 0,
});

export type LocationValue = { state: string; region: string; city: string };

export function normalizeCity(value: string) {
  return (value || "")
    .toLowerCase()
    .replace(/[.'’]/g, "")
    .replace(/\bst\b/g, "saint")
    .replace(/\bft\b/g, "fort")
    .replace(/\bmt\b/g, "mount")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function parseLocation(location: string | undefined) {
  const parts = (location || "").split(",").map((part) => part.trim()).filter(Boolean);
  while (parts.length > 1 && /^(us|usa|united states|united states of america)$/i.test(parts[parts.length - 1])) {
    parts.pop();
  }
  if (!parts.length) return { city: "", state: "" };
  const last = parts[parts.length - 1].replace(/\s+\d{5}(?:-\d{4})?$/, "");
  const state = stateAbbrFrom(last);
  if (!state) return { city: parts.length === 1 ? parts[0] : "", state: "" };
  let city = "";
  for (let i = parts.length - 2; i >= 0; i--) {
    const candidate = parts[i].replace(/\s+[A-Z]{2}\s+\d{5}(?:-\d{4})?$/i, "");
    if (stateAbbrFrom(candidate) === state) continue;
    city = candidate;
    break;
  }
  return { city, state };
}

function register(state: string, data: StateData) {
  const cities: LoadedState["cities"] = new Map();
  for (const [region, , names] of data) {
    for (const name of names.split("|")) {
      if (name) cities.set(normalizeCity(name), { name, region });
    }
  }
  store.states.set(state, { cities });
}

function loadServer(state: string) {
  if (typeof window !== "undefined" || typeof process === "undefined") return;
  const proc = process as typeof process & {
    getBuiltinModule?: (name: string) => {
      readFileSync?: (path: string, encoding: string) => string;
      existsSync?: (path: string) => boolean;
    };
  };
  const fs = proc.getBuiltinModule?.("fs");
  if (!fs?.readFileSync || !fs.existsSync) return;
  for (const base of [`${process.cwd()}/public/location-regions`, `${process.cwd()}/apps/web/public/location-regions`]) {
    const path = `${base}/${state}.json`;
    if (fs.existsSync(path)) {
      register(state, JSON.parse(fs.readFileSync(path, "utf8")) as StateData);
      return;
    }
  }
}

function getState(state: string) {
  if (!REGION_INDEX[state]) return undefined;
  if (!store.states.has(state)) {
    if (typeof window === "undefined") loadServer(state);
    else void loadRegionData(state).catch(() => undefined);
  }
  return store.states.get(state);
}

export function loadRegionData(state: string): Promise<void> {
  if (!REGION_INDEX[state] || store.states.has(state)) return Promise.resolve();
  if (typeof window === "undefined") {
    loadServer(state);
    return Promise.resolve();
  }
  const existing = store.pending.get(state);
  if (existing) return existing;
  const promise = fetch(`/location-regions/${state}.json`)
    .then(async (response) => {
      if (!response.ok) throw new Error("Could not load regions.");
      register(state, (await response.json()) as StateData);
      store.version++;
      store.listeners.forEach((listener) => listener());
    })
    .finally(() => {
      store.pending.delete(state);
    });
  store.pending.set(state, promise);
  return promise;
}

export function subscribeRegions(listener: () => void) {
  store.listeners.add(listener);
  return () => {
    store.listeners.delete(listener);
  };
}

export function regionVersion() {
  return store.version;
}

export function regionsForState(state: string) {
  const states = state ? [state] : Object.keys(REGION_INDEX);
  return states.flatMap((abbr) =>
    (REGION_INDEX[abbr] ?? []).map(([id, name]) => ({ id, name, state: abbr })),
  );
}

export function regionById(id: string | undefined) {
  if (!id) return null;
  const state = id.slice(0, 2);
  const found = REGION_INDEX[state]?.find(([key]) => key === id);
  return found ? { id, name: found[1], state } : null;
}

export function locationRegion(location: string | undefined, selected?: string) {
  const place = parseLocation(location);
  const chosen = regionById(selected);
  if (chosen && (!place.state || chosen.state === place.state)) return chosen;
  if (!place.state || !place.city) return null;
  const data = getState(place.state);
  if (!data) return null;
  for (const city of place.city.split("/")) {
    const found = data.cities.get(normalizeCity(city));
    if (found) return regionById(found.region);
  }
  return null;
}

export function citiesForRegion(state: string, region = "") {
  const data = state ? getState(state) : undefined;
  if (!data) return [];
  return [...data.cities.values()]
    .filter((city) => !region || city.region === region)
    .map((city) => city.name)
    .sort((a, b) => a.localeCompare(b));
}

export function matchesLocation(
  location: string | undefined,
  filters: { state?: string; region?: string; city?: string },
  selectedRegion?: string,
) {
  const place = parseLocation(location);
  if (filters.state && place.state !== filters.state.toUpperCase()) return false;
  if (filters.region && locationRegion(location, selectedRegion)?.id !== filters.region) return false;
  if (filters.city?.trim()) {
    const city = normalizeCity(filters.city);
    if (normalizeCity(place.city) !== city && !place.city.split("/").some((part) => normalizeCity(part) === city)) {
      return false;
    }
  }
  return true;
}

export function locationWithRegion(location: string | undefined, selected?: string) {
  const value = location || "";
  const region = locationRegion(value, selected);
  if (!region || region.id.endsWith("-other")) return value;
  return value ? `${value} · ${region.name}` : region.name;
}
