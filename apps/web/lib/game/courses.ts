import {
  FT, clamp, distance, hashString, headingTo, holeLength, populateHole, randomGenerator,
  segmentDistance, suggestedPar,
  type CourseInfo, type Density, type Hole, type Point, type Tree, type Water,
} from "./holes";
import { attachMappedLayouts, colorFromTags } from "./layouts";
import { LIMONA_ID, limonaCourse } from "./limona";

export const FEATURED_COURSES: CourseInfo[] = [
  { id: LIMONA_ID, name: "Limona DGC", location: "Brandon, Florida", lat: 27.960737, lon: -82.310241 },
  { id: "node-2573194906", name: "Cliff Stephens Disc Golf", location: "Clearwater, Florida", lat: 27.9743554, lon: -82.720077 },
  { id: "node-6820721620", name: "Northeast Coachman Park Disc Golf Course", location: "Clearwater, Florida", lat: 27.9763767, lon: -82.7372096 },
  { id: "node-7903697194", name: "Maple Hill Disc Golf", location: "Leicester, Massachusetts", lat: 42.2762112, lon: -71.8954562 },
  { id: "way-581337514", name: "Winthrop University Disc Golf Course", location: "Rock Hill, South Carolina", lat: 34.9410751, lon: -81.0130626 },
];

const UA = "SponsorMyDiscGolf/1.0 (disc golf course game)";

type Geo = { lat: number; lon: number };
type Element = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: Geo;
  geometry?: Array<Geo | null>;
  tags?: Record<string, string>;
};

export function validCourseId(id: unknown): id is string {
  return typeof id === "string" && /^(node|way|relation)-\d{1,16}$/.test(id);
}

async function overpass(query: string): Promise<Element[]> {
  const endpoints = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];
  let lastError: unknown;
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(18000),
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`Map service returned ${response.status}`);
      const data = (await response.json()) as { elements?: Element[]; remark?: string };
      if (!Array.isArray(data.elements) || (data.remark && /error|timed out/i.test(data.remark))) {
        throw new Error("Map service returned incomplete data");
      }
      return data.elements;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("Map service unavailable");
}

type PhotonFeature = {
  properties?: {
    osm_type?: string;
    osm_id?: number;
    osm_key?: string;
    osm_value?: string;
    name?: string;
    city?: string;
    county?: string;
    state?: string;
    country?: string;
  };
  geometry?: { coordinates?: [number, number] };
};

const searchCache = new Map<string, { at: number; results: CourseInfo[] }>();

export async function searchCourses(query: string): Promise<CourseInfo[]> {
  const key = query.toLowerCase();
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.results;

  const local = FEATURED_COURSES.filter((c) => `${c.name} ${c.location}`.toLowerCase().includes(key));
  const results: CourseInfo[] = [...local];
  const add = (c: CourseInfo) => {
    if (validCourseId(c.id) && !results.some((r) => r.id === c.id)) results.push(c);
  };

  try {
    const params = new URLSearchParams({ q: query, limit: "15", lang: "en" });
    params.append("osm_tag", "leisure:disc_golf_course");
    params.append("osm_tag", "sport:disc_golf");
    const response = await fetch(`https://photon.komoot.io/api/?${params}`, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Course search failed");
    const data = (await response.json()) as { features?: PhotonFeature[] };
    for (const feature of data.features ?? []) {
      const p = feature.properties;
      const coords = feature.geometry?.coordinates;
      if (!p || !coords) continue;
      const type = p.osm_type === "N" ? "node" : p.osm_type === "W" ? "way" : p.osm_type === "R" ? "relation" : "";
      if (!type || !p.osm_id) continue;
      add({
        id: `${type}-${p.osm_id}`,
        name: p.name || "Disc golf course",
        location: [...new Set([p.city || p.county, p.state, p.country].filter(Boolean))].join(", "),
        lat: coords[1],
        lon: coords[0],
      });
    }
  } catch (error) {
    if (!results.length) throw error;
  }

  // If the query is a city or park, find disc golf courses near that place.
  if (results.length < 3) {
    try {
      const place = await geocode(query);
      if (place) {
        const elements = await overpass(
          `[out:json][timeout:15];nwr(around:20000,${place.lat},${place.lon})["leisure"="disc_golf_course"];out center tags 20;`,
        );
        for (const e of elements) {
          const lat = e.lat ?? e.center?.lat;
          const lon = e.lon ?? e.center?.lon;
          if (lat === undefined || lon === undefined) continue;
          add({
            id: `${e.type}-${e.id}`,
            name: e.tags?.name || "Disc golf course",
            location: place.name,
            lat,
            lon,
          });
        }
      }
    } catch {
      // Keep any direct matches already found.
    }
  }

  if (searchCache.size > 200) searchCache.clear();
  searchCache.set(key, { at: Date.now(), results: results.slice(0, 20) });
  return results.slice(0, 20);
}

let lastGeocode = 0;
async function geocode(query: string) {
  const wait = Math.max(0, 1100 - (Date.now() - lastGeocode));
  lastGeocode = Date.now() + wait;
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
  const params = new URLSearchParams({ q: query, format: "jsonv2", limit: "1" });
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!response.ok) return null;
  const data = (await response.json()) as Array<{ lat: string; lon: string; display_name: string }>;
  if (!data[0]) return null;
  return {
    lat: Number(data[0].lat),
    lon: Number(data[0].lon),
    name: data[0].display_name.split(",").slice(0, 3).join(","),
  };
}

function locationOf(e: Element): Geo | null {
  if (typeof e.lat === "number" && typeof e.lon === "number") return { lat: e.lat, lon: e.lon };
  if (e.center) return e.center;
  const geometry = (e.geometry ?? []).filter((g): g is Geo => Boolean(g));
  if (!geometry.length) return null;
  return {
    lat: geometry.reduce((sum, g) => sum + g.lat, 0) / geometry.length,
    lon: geometry.reduce((sum, g) => sum + g.lon, 0) / geometry.length,
  };
}

function simplify(path: Point[]): Point[] {
  if (path.length <= 2) return path;
  const keep = (points: Point[], tolerance: number): Point[] => {
    let max = 0;
    let index = 0;
    for (let i = 1; i < points.length - 1; i++) {
      const d = segmentDistance(points[i], points[0], points[points.length - 1]);
      if (d > max) {
        max = d;
        index = i;
      }
    }
    if (max <= tolerance) return [points[0], points[points.length - 1]];
    return [...keep(points.slice(0, index + 1), tolerance).slice(0, -1), ...keep(points.slice(index), tolerance)];
  };
  let tolerance = 3;
  let result = keep(path, tolerance);
  while (result.length > 12) {
    tolerance *= 1.5;
    result = keep(result, tolerance);
  }
  return result;
}

function inside(p: Point, polygon: Point[]) {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) {
      result = !result;
    }
  }
  return result;
}

export async function generateCourse(id: string): Promise<{ name: string; holes: Hole[] }> {
  if (id === LIMONA_ID) return limonaCourse();
  const [type, osmId] = id.split("-");
  const selected = await overpass(`[out:json][timeout:15];${type}(${osmId});out center tags;`);
  const course = selected[0];
  const center = course ? locationOf(course) : null;
  if (!course || !center) throw new Error("Course not found");
  const tags = course.tags ?? {};
  if (tags.leisure !== "disc_golf_course" && tags.sport !== "disc_golf") {
    throw new Error("The selected place is not a disc golf course");
  }

  const at = `${center.lat},${center.lon}`;
  const elements = await overpass(
    `[out:json][timeout:25];(` +
      `nwr(around:650,${at})["disc_golf"];` +
      `nwr(around:350,${at})["natural"~"^(wood|water|tree)$"];` +
      `nwr(around:350,${at})["landuse"="forest"];` +
      `nwr(around:650,${at})["leisure"="disc_golf_course"];` +
    `);out geom 500;`,
  );

  const project = (g: Geo): Point => ({
    x: (g.lon - center.lon) * 111320 * Math.cos((center.lat * Math.PI) / 180),
    z: (g.lat - center.lat) * 110540,
  });
  const geometry = (e: Element) => (e.geometry ?? []).filter((g): g is Geo => Boolean(g)).map(project);

  // Exclude features that are closer to a neighboring disc golf course.
  const neighbors = elements
    .filter((e) => e.tags?.leisure === "disc_golf_course" && `${e.type}-${e.id}` !== id)
    .map(locationOf)
    .filter((g): g is Geo => Boolean(g))
    .map(project);
  const belongs = (p: Point) => {
    const own = Math.hypot(p.x, p.z);
    return neighbors.every((n) => own <= distance(n, p) + 30);
  };

  const seed = hashString(id);
  const rand = randomGenerator(seed);
  let worldPath: Point[] | null = null;
  let holeTags: Record<string, string> = {};
  let note = "";

  const holeNumber = (e: Element) => {
    const n = Number.parseInt(e.tags?.ref ?? e.tags?.["disc_golf:hole"] ?? "", 10);
    return Number.isFinite(n) ? n : 999;
  };
  const usable = (path: Point[]) => {
    if (path.length < 2) return false;
    const direct = distance(path[0], path[path.length - 1]);
    const length = holeLength({ path });
    return direct >= 15 && length <= 320 && belongs(path[0]);
  };

  const mapped = elements
    .filter((e) => e.type === "way" && e.tags?.disc_golf === "hole")
    .sort((a, b) => holeNumber(a) - holeNumber(b) || a.id - b.id);
  for (const e of mapped) {
    const path = simplify(geometry(e));
    if (usable(path)) {
      worldPath = path;
      holeTags = e.tags ?? {};
      note = "Hole layout is based on the mapped tee and basket. Map data © OpenStreetMap contributors.";
      break;
    }
  }

  const tees = elements.filter((e) => e.tags?.disc_golf === "tee" && locationOf(e));
  const baskets = elements.filter((e) => e.tags?.disc_golf === "basket" && locationOf(e));
  if (!worldPath) {
    const pairs: Array<{ tee: Element; basket: Element; path: Point[]; score: number }> = [];
    for (const tee of tees) {
      for (const basket of baskets) {
        const a = project(locationOf(tee)!);
        const b = project(locationOf(basket)!);
        const path = [a, b];
        if (!usable(path)) continue;
        const tn = holeNumber(tee);
        const bn = holeNumber(basket);
        const matched = tn !== 999 && tn === bn;
        if (tn !== 999 && bn !== 999 && tn !== bn) continue;
        const d = distance(a, b);
        const score = matched
          ? tn
          : 1000 + Math.abs(d - 85) + Math.hypot(a.x, a.z) * 0.15;
        pairs.push({ tee, basket, path, score });
      }
    }
    pairs.sort((a, b) => a.score - b.score);
    if (pairs[0]) {
      const pair = pairs[0];
      worldPath = pair.path;
      holeTags = { ...pair.tee.tags, ...pair.basket.tags };
      const matched = holeNumber(pair.tee) !== 999 && holeNumber(pair.tee) === holeNumber(pair.basket);
      note = matched
        ? "Hole layout is based on the mapped tee and basket. Map data © OpenStreetMap contributors."
        : "Hole layout is estimated from nearby mapped tees and baskets. Map data © OpenStreetMap contributors.";
    }
  }

  const mappedLayout = Boolean(worldPath);
  if (!worldPath) {
    const length = (230 + Math.round(rand() * 150)) * FT;
    const bend = (rand() - 0.5) * 0.9;
    const first = length * 0.6;
    worldPath = Math.abs(bend) < 0.15
      ? [{ x: 0, z: 0 }, { x: 0, z: length }]
      : [
          { x: 0, z: 0 },
          { x: 0, z: first },
          { x: Math.sin(bend) * (length - first), z: first + Math.cos(bend) * (length - first) },
        ];
    note = "This course has no complete hole mapping available, so this hole was generated using the course's surrounding map data. Map data © OpenStreetMap contributors.";
  }

  const origin = worldPath[0];
  const angle = headingTo(worldPath[0], worldPath[1]);
  const transform = (p: Point): Point => {
    const dx = p.x - origin.x;
    const dz = p.z - origin.z;
    return {
      x: Math.round((dx * Math.cos(angle) - dz * Math.sin(angle)) * 100) / 100,
      z: Math.round((dx * Math.sin(angle) + dz * Math.cos(angle)) * 100) / 100,
    };
  };
  const path = worldPath.map(transform);
  const lengthFt = holeLength({ path }) / FT;
  const taggedPar = Number.parseInt(holeTags.par ?? holeTags["disc_golf:par"] ?? "", 10);
  const par = taggedPar >= 2 && taggedPar <= 6 ? taggedPar : suggestedPar(lengthFt);

  const forests: Point[][] = [];
  const water: Water[] = [];
  const trees: Tree[] = [];
  for (const e of elements) {
    const t = e.tags ?? {};
    if (t.natural === "tree") {
      const loc = locationOf(e);
      if (loc) {
        const p = transform(project(loc));
        if (Math.abs(p.x) < 400 && Math.abs(p.z) < 400) {
          trees.push({ ...p, scale: 1.4 + rand(), pine: rand() < 0.3 });
        }
      }
      continue;
    }
    const polygon = geometry(e).map(transform);
    if (polygon.length < 3) continue;
    if (t.natural === "wood" || t.landuse === "forest") forests.push(polygon);
    if (t.natural === "water") {
      const xs = polygon.map((p) => p.x);
      const zs = polygon.map((p) => p.z);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const minZ = Math.min(...zs), maxZ = Math.max(...zs);
      const w = {
        x: (minX + maxX) / 2,
        z: (minZ + maxZ) / 2,
        rx: clamp((maxX - minX) / 2, 1, 180),
        rz: clamp((maxZ - minZ) / 2, 1, 180),
        rotation: 0,
      };
      const near = path.some((p, i) => i > 0 && segmentDistance(w, path[i - 1], p) < 40 + Math.max(w.rx, w.rz));
      if (near && water.length < 16) water.push(w);
    }
  }

  let forestSamples = 0;
  for (let i = 0; i < 30; i++) {
    const p = path[Math.min(path.length - 1, Math.floor((i / 30) * path.length))];
    const sample = { x: p.x + (rand() - 0.5) * 60, z: p.z + (rand() - 0.5) * 30 };
    if (forests.some((f) => inside(sample, f))) forestSamples++;
  }
  const density: Density = forestSamples >= 10
    ? "wooded"
    : forestSamples >= 3
      ? "scattered"
      : forests.length
        ? "open"
        : (["open", "scattered", "scattered", "wooded"] as const)[Math.floor(rand() * 4)];

  const name = tags.name || "Disc golf course";
  const number = holeTags.ref || "1";
  const hole = populateHole(
    {
      id: `${id}-1`,
      name: `${name} — Hole ${/^\d+$/.test(number) ? number : "1"}`,
      par,
      path,
      fairwayWidth: density === "wooded" ? 18 : density === "open" ? 28 : 22,
      note,
    },
    density,
    !mappedLayout && water.length === 0 && rand() < 0.35,
    seed,
    trees.slice(0, 100),
    water,
  );
  const holeNo = Number.parseInt(String(holeTags.ref ?? holeTags["disc_golf:hole"] ?? ""), 10);
  const sameHole = (e: Element) => Number.isFinite(holeNo) && holeNumber(e) === holeNo;
  const laid = mappedLayout
    ? attachMappedLayouts(
      hole,
      tees.filter(sameHole).map((e) => ({ ...transform(project(locationOf(e)!)), color: colorFromTags(e.tags) })),
      baskets.filter(sameHole).map((e) => ({ ...transform(project(locationOf(e)!)), color: colorFromTags(e.tags) })),
    )
    : hole;
  return { name, holes: [laid] };
}
