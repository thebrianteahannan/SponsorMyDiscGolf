import { courseOfHole } from "./weather";
import { FEATURED_COURSES } from "./courses";

export type Place = { lat: number; lon: number; location: string };
export type BirdSpecies = {
  id: string; name: string; color: string; belly: string; accent: string;
  size: number; span: number; neck: number; flap: number; height: number;
};
export type GroundSpecies = {
  id: string; name: string; fur: string; belly: string; size: number;
  ears: number; tail: "bush" | "puff" | "flag" | "short" | "long"; gait: "scamper" | "hop" | "walk" | "waddle" | "slither"; climb: boolean;
};
export type Fauna = { region: string; birds: BirdSpecies[]; ground: GroundSpecies[] };

const bird = (id: string, name: string, color: string, belly: string, accent: string, size: number, span: number, neck: number, flap: number, height: number): BirdSpecies =>
  ({ id, name, color, belly, accent, size, span, neck, flap, height });
const ground = (id: string, name: string, fur: string, belly: string, size: number, ears: number, tail: GroundSpecies["tail"], gait: GroundSpecies["gait"], climb: boolean): GroundSpecies =>
  ({ id, name, fur, belly, size, ears, tail, gait, climb });

const BIRDS = {
  cardinal: bird("cardinal", "cardinal", "#c4232c", "#8e1c24", "#e8622a", 1, 1, 0.2, 11, 4.2),
  jay: bird("jay", "blue jay", "#3d6ea8", "#d9e4f2", "#1c1c1c", 1.05, 1.08, 0.22, 10, 5),
  robin: bird("robin", "robin", "#5c534c", "#c4522a", "#e7c15a", 1, 1, 0.18, 11, 3.6),
  crow: bird("crow", "crow", "#1c1f24", "#14171b", "#0d0d0d", 1.35, 1.28, 0.16, 7, 8),
  chickadee: bird("chickadee", "chickadee", "#6d7380", "#f2efe6", "#1a1a1a", 0.72, 0.85, 0.16, 14, 3.2),
  mockingbird: bird("mockingbird", "mockingbird", "#8d8a84", "#ece7dc", "#f4f1ea", 1, 1.05, 0.2, 10, 4.4),
  gull: bird("gull", "gull", "#e7edf2", "#f7fafc", "#f0c14a", 1.25, 1.5, 0.18, 6, 9),
  heron: bird("heron", "heron", "#8ea0b5", "#d5dde6", "#e0b14a", 1.7, 1.75, 0.85, 4.5, 6),
  osprey: bird("osprey", "osprey", "#4a4038", "#f3efe6", "#2a241c", 1.55, 1.85, 0.2, 5, 12),
  hawk: bird("hawk", "hawk", "#6b4a32", "#d8c3a4", "#3a2a1c", 1.45, 1.75, 0.18, 5.5, 13),
  magpie: bird("magpie", "magpie", "#1d2430", "#f4f6f8", "#1a1a1a", 1.15, 1.12, 0.2, 9, 5.5),
  raven: bird("raven", "raven", "#16181d", "#101217", "#0a0a0a", 1.4, 1.38, 0.16, 6.5, 10),
  blackbird: bird("blackbird", "blackbird", "#1a1c20", "#1a1c20", "#e0a325", 1, 1, 0.18, 11, 4),
  scrubjay: bird("scrubjay", "scrub jay", "#4d78b0", "#c5d0dc", "#243044", 1, 1.02, 0.2, 10, 4.6),
  dove: bird("dove", "dove", "#b7a898", "#d9cfc3", "#8a7d70", 1, 1.05, 0.16, 9, 4),
  woodpecker: bird("woodpecker", "woodpecker", "#2c241c", "#f0e6d4", "#2a2622", 1.05, 1.05, 0.18, 12, 5.2),
  goldfinch: bird("goldfinch", "goldfinch", "#e0b325", "#f4e7a8", "#1a1a1a", 0.7, 0.82, 0.14, 15, 3.4),
  goose: bird("goose", "goose", "#6d6258", "#d9d0c4", "#1a1a1a", 1.8, 1.7, 0.45, 5, 11),
  ibis: bird("ibis", "ibis", "#f4f1ea", "#f7f4ee", "#e07a3a", 1.45, 1.55, 0.55, 6, 7),
  anhinga: bird("anhinga", "anhinga", "#1c1f24", "#d8d2c6", "#c9a24a", 1.5, 1.6, 0.7, 5.5, 8),
  duck: bird("duck", "mallard", "#6b5340", "#efe6d6", "#e0b14a", 1.12, 1.15, 0.28, 8, 4.5),
  laughinggull: bird("laughinggull", "laughing gull", "#eef2f5", "#f7fafc", "#8e2a26", 1.1, 1.35, 0.18, 7, 8),
  westgull: bird("westgull", "western gull", "#eef2f5", "#f7fafc", "#f0c14a", 1.35, 1.55, 0.18, 5.5, 9),
  stellers: bird("stellers", "Steller's jay", "#2c5690", "#3f74b5", "#15171c", 1.08, 1.08, 0.22, 10, 5),
  eurobin: bird("eurobin", "robin", "#7d6f57", "#d9672e", "#2a241c", 0.72, 0.85, 0.14, 13, 3.2),
  carrion: bird("carrion", "carrion crow", "#1a1c20", "#14161a", "#0d0d0d", 1.35, 1.28, 0.16, 7, 8),
  eumagpie: bird("eumagpie", "magpie", "#1d2430", "#f4f6f8", "#1a1a1a", 1.12, 1.1, 0.2, 9, 5.5),
  woodpigeon: bird("woodpigeon", "wood pigeon", "#8a94a3", "#b89aa2", "#e08a3a", 1.25, 1.25, 0.18, 8, 6),
  gswood: bird("gswood", "great spotted woodpecker", "#1c1c1e", "#f0eadf", "#2a2a2a", 0.95, 1, 0.16, 12, 5),
  wren: bird("wren", "cactus wren", "#8a6a48", "#e6d3b4", "#3a2a1c", 0.68, 0.8, 0.14, 15, 2.8),
};

const GROUND = {
  squirrel: ground("squirrel", "squirrel", "#8a684c", "#e4d5c4", 1, 0.35, "bush", "scamper", true),
  graySquirrel: ground("graySquirrel", "gray squirrel", "#8d8b88", "#ece7e1", 1.05, 0.32, "bush", "scamper", true),
  chipmunk: ground("chipmunk", "chipmunk", "#a97845", "#f0e2cc", 0.72, 0.28, "bush", "scamper", true),
  rabbit: ground("rabbit", "rabbit", "#8d7a68", "#efe6da", 1.05, 1.15, "puff", "hop", false),
  deer: ground("deer", "deer", "#8a6240", "#d7c2a4", 2.15, 0.7, "flag", "walk", false),
  armadillo: ground("armadillo", "armadillo", "#8d8478", "#cfc6ba", 0.95, 0.45, "short", "waddle", false),
  snake: ground("snake", "black racer", "#2a2c28", "#c8c2b4", 1.8, 0, "long", "slither", false),
  gator: ground("gator", "alligator", "#3f4a32", "#c4b48a", 2.35, 0.05, "long", "waddle", false),
};

const REGIONS: Record<string, Fauna> = {
  florida: { region: "florida", birds: [BIRDS.mockingbird, BIRDS.cardinal, BIRDS.laughinggull, BIRDS.heron, BIRDS.osprey, BIRDS.ibis, BIRDS.anhinga, BIRDS.crow, BIRDS.hawk, BIRDS.duck], ground: [GROUND.graySquirrel, GROUND.armadillo, GROUND.rabbit, GROUND.snake, GROUND.gator, GROUND.deer] },
  southeast: { region: "southeast", birds: [BIRDS.cardinal, BIRDS.jay, BIRDS.mockingbird, BIRDS.robin, BIRDS.crow, BIRDS.dove, BIRDS.woodpecker, BIRDS.hawk], ground: [GROUND.graySquirrel, GROUND.deer, GROUND.rabbit] },
  northeast: { region: "northeast", birds: [BIRDS.jay, BIRDS.chickadee, BIRDS.robin, BIRDS.crow, BIRDS.hawk, BIRDS.cardinal, BIRDS.woodpecker, BIRDS.goldfinch], ground: [GROUND.graySquirrel, GROUND.chipmunk, GROUND.deer] },
  midwest: { region: "midwest", birds: [BIRDS.robin, BIRDS.jay, BIRDS.crow, BIRDS.cardinal, BIRDS.hawk, BIRDS.goldfinch, BIRDS.dove, BIRDS.goose], ground: [GROUND.squirrel, GROUND.rabbit, GROUND.deer] },
  west: { region: "west", birds: [BIRDS.magpie, BIRDS.raven, BIRDS.hawk, BIRDS.robin, BIRDS.stellers, BIRDS.crow, BIRDS.dove], ground: [GROUND.chipmunk, GROUND.deer, GROUND.squirrel] },
  pacific: { region: "pacific", birds: [BIRDS.scrubjay, BIRDS.westgull, BIRDS.crow, BIRDS.hawk, BIRDS.robin, BIRDS.raven, BIRDS.osprey], ground: [GROUND.graySquirrel, GROUND.rabbit, GROUND.deer] },
  desert: { region: "desert", birds: [BIRDS.dove, BIRDS.raven, BIRDS.hawk, BIRDS.crow, BIRDS.wren], ground: [GROUND.rabbit, GROUND.squirrel, GROUND.chipmunk] },
  europe: { region: "europe", birds: [BIRDS.blackbird, BIRDS.eumagpie, BIRDS.carrion, BIRDS.gull, BIRDS.eurobin, BIRDS.woodpigeon, BIRDS.gswood], ground: [GROUND.squirrel, GROUND.rabbit, GROUND.deer] },
  tropics: { region: "tropics", birds: [BIRDS.laughinggull, BIRDS.heron, BIRDS.mockingbird, BIRDS.ibis, BIRDS.osprey, BIRDS.dove], ground: [GROUND.squirrel, GROUND.rabbit] },
  woods: { region: "woods", birds: [BIRDS.robin, BIRDS.jay, BIRDS.cardinal, BIRDS.chickadee, BIRDS.crow, BIRDS.woodpecker, BIRDS.goldfinch, BIRDS.dove], ground: [GROUND.squirrel, GROUND.chipmunk, GROUND.rabbit, GROUND.deer] },
};

export function regionOf(place: Place | null, holeId: string) {
  const course = courseOfHole(holeId);
  if (course === "node-2573194906" || course === "node-6820721620" || course === "way-678302371") return "florida";
  if (course === "node-7903697194") return "northeast";
  if (course === "way-581337514") return "southeast";
  if (!place) return "woods";
  const { lat, lon } = place;
  const text = place.location.toLowerCase();
  if (text.includes("florida")) return "florida";
  if (lon > -25 && lon < 45 && lat > 34 && lat < 72) return "europe";
  if (Math.abs(lat) < 23) return "tropics";
  if (lat > 24 && lat < 31.2 && lon < -79.5 && lon > -88) return "florida";
  if (lat >= 31 && lat < 37.2 && lon < -103 && lon > -116) return "desert";
  if (lon < -117 && lat > 32 && lat < 49.5) return "pacific";
  if (lon < -104 && lat > 31 && lat < 49.5) return "west";
  if (lat >= 36.5 && lon > -80 && lon < -66) return "northeast";
  if (lat >= 30 && lat < 37.5 && lon > -92 && lon < -75) return "southeast";
  if (lat >= 36 && lat < 49.5 && lon > -104 && lon <= -80) return "midwest";
  if (lat > 24 && lat < 50 && lon > -130 && lon < -60) return "southeast";
  return "woods";
}

function shuffled<T>(list: T[], holeId: string) {
  const copy = [...list];
  let seed = 2166136261;
  for (let i = 0; i < holeId.length; i++) seed = Math.imul(seed ^ holeId.charCodeAt(i), 16777619);
  const rand = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507);
    seed = Math.imul(seed ^ (seed >>> 13), 3266489909);
    return ((seed ^= seed >>> 16) >>> 0) / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function faunaPool(holeId: string, place: Place | null) {
  return REGIONS[regionOf(place, holeId)] ?? REGIONS.woods;
}

export function faunaFor(holeId: string, place: Place | null) {
  const pool = faunaPool(holeId, place);
  return {
    region: pool.region,
    birds: shuffled(pool.birds, holeId),
    ground: shuffled(pool.ground, `${holeId}-ground`),
  };
}

export function featuredPlace(holeId: string): Place | null {
  const course = courseOfHole(holeId);
  const found = FEATURED_COURSES.find((c) => c.id === course);
  return found ? { lat: found.lat, lon: found.lon, location: found.location } : null;
}

const places = new Map<string, Promise<Place | null>>();
export function loadCoursePlace(holeId: string) {
  const known = featuredPlace(holeId);
  if (known) return Promise.resolve(known);
  const course = courseOfHole(holeId);
  if (!course) return Promise.resolve(null);
  const hit = places.get(course);
  if (hit) return hit;
  const pending = fetch(`/api/game/weather?course=${encodeURIComponent(course)}`)
    .then((r) => r.ok ? r.json() as Promise<{ lat?: number; lon?: number }> : null)
    .then((d) => d && typeof d.lat === "number" && typeof d.lon === "number" ? { lat: d.lat, lon: d.lon, location: "" } : null)
    .catch(() => null);
  places.set(course, pending);
  return pending;
}

export function speciesLabel(holeId: string, kind: "bird" | "squirrel", index: number, place: Place | null = featuredPlace(holeId)) {
  const fauna = faunaFor(holeId, place);
  const list = kind === "bird" ? fauna.birds : fauna.ground;
  return list[index % list.length]?.name ?? (kind === "bird" ? "bird" : "squirrel");
}
