import { createHash } from "node:crypto";
import { featuredFallbackPlayers, localFeaturedPlayers } from "@/lib/adminPlayerSearch";
import { collectRecentFeaturedResults, tierWeight } from "@/lib/featuredRecent";
import { refreshFeaturedSocials, storedSocials } from "@/lib/featuredSocial";
import { featuredCategory, type FeaturedGroups, type FeaturedPlayer, type FeaturedResult, type SocialSnapshot } from "@/lib/featuredTypes";
import { supabaseRest } from "@/lib/supabaseRest";
import type { PastTournament, SocialFollowers, SocialLinks } from "@/lib/types";
import { stateFromHometown, US_STATES } from "@/lib/usStates";

const DAY = 86400000;
const KIND = "featured-weekly";

type Snapshot = {
  week: string;
  national: FeaturedPlayer[];
  states: Record<string, FeaturedPlayer[]>;
  split?: {
    national: FeaturedGroups;
    states: Record<string, FeaturedGroups>;
  };
  socials: Record<string, SocialSnapshot>;
  recent: FeaturedResult[];
};

type Row = {
  pdga_number: string;
  slug: string;
  has_profile: boolean;
  name: string | null;
  hometown: string | null;
  rating: number | null;
  division: string | null;
  photoUrl: string | null;
  past: PastTournament[] | null;
  socials: SocialLinks | null;
  followers: SocialFollowers | null;
};

type Candidate = Omit<FeaturedPlayer, "reasons"> & {
  results: Array<{ event: string; date: string; tier: string; place: string }>;
};

type Scored = FeaturedPlayer & { score: number };

const shared = globalThis as typeof globalThis & {
  __featuredLoading?: Map<string, Promise<Snapshot>>;
  __featuredCache?: Map<string, Snapshot>;
};
const loading = (shared.__featuredLoading ??= new Map());
const cache = (shared.__featuredCache ??= new Map());

export function featuredWeek(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const date = new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

function weekId(week: string) {
  const hex = createHash("sha256").update(`smdg-featured-${week}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function readWeek(week: string): Promise<Snapshot | null> {
  const cached = cache.get(week);
  if (cached) return cached;
  const rows = await supabaseRest<Array<{ result: Snapshot }>>(
    `/rest/v1/scraper_jobs?id=eq.${weekId(week)}&kind=eq.${KIND}&select=result`,
  );
  const snapshot = rows[0]?.result ?? null;
  if (snapshot) {
    if (cache.size >= 8) cache.delete(cache.keys().next().value!);
    cache.set(week, snapshot);
  }
  return snapshot;
}

export async function featuredWeeks() {
  const rows = await supabaseRest<Array<{ week: string }>>(
    `/rest/v1/scraper_jobs?kind=eq.${KIND}&select=week:payload->>week&order=payload->>week.desc&limit=1000`,
  );
  return rows.map((row) => row.week).filter(Boolean);
}

function placement(place: string) {
  const match = String(place ?? "").trim().match(/^T?(\d+)T?$/i);
  return match ? Number(match[1]) : 0;
}

function ordinal(value: number) {
  const suffix = value % 100 >= 11 && value % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[value % 10] ?? "th";
  return `${value}${suffix}`;
}

function scoreCandidate(candidate: Candidate, now: number, social?: SocialSnapshot, previous?: SocialSnapshot): Scored {
  const signals: Array<{ score: number; reason: string }> = [];
  const seen: Array<{ name: string; time: number }> = [];
  const results = [...candidate.results].sort((a, b) => b.date.localeCompare(a.date));
  for (const result of results) {
    const time = Date.parse(`${result.date.slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(time)) continue;
    const age = Math.floor((now - time) / DAY);
    if (age < 0 || age > 90) continue;
    const name = result.event.trim().toLowerCase();
    // Stored histories use the start date; collected results use the end date.
    if (seen.some((event) => event.name === name && Math.abs(event.time - time) <= 14 * DAY)) continue;
    seen.push({ name, time });
    const place = placement(result.place);
    const weight = tierWeight(result.tier);
    if (!place || !weight) continue;
    let finish = 0;
    if (place === 1) finish = 1;
    else if (place === 2) finish = 0.75;
    else if (place === 3) finish = 0.6;
    else if (place <= 5) finish = 0.4;
    else if (place <= 10 && weight >= 55) finish = 0.25;
    if (!finish) continue;
    const recency = age <= 7 ? 1 : age <= 14 ? 0.85 : age <= 30 ? 0.65 : 0.3;
    const division = /^(MPO|FPO)$/i.test(candidate.division) ? 1 : 0.7;
    const date = new Date(time).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    signals.push({
      score: weight * finish * recency * division,
      reason: place === 1 ? `Won ${result.event} (${date})` : `Finished ${ordinal(place)} at ${result.event} (${date})`,
    });
  }
  signals.sort((a, b) => b.score - a.score);
  const selected = signals.slice(0, 3);

  let gained = 0;
  let posts = 0;
  for (const [network, account] of Object.entries(social ?? {})) {
    const old = previous?.[network];
    if (!old || old.url !== account.url) continue;
    if (old.followers > 0 && account.followers > old.followers) gained += account.followers - old.followers;
    if (old.posts !== null && account.posts !== null && account.posts > old.posts) posts += account.posts - old.posts;
  }
  if (gained >= 50) {
    selected.push({
      score: Math.min(80, 15 + Math.log10(gained) * 15),
      reason: `Gained ${gained.toLocaleString("en-US")} social followers since the previous week`,
    });
  }
  if (posts >= 3) {
    selected.push({
      score: Math.min(40, posts * 5),
      reason: `Shared ${posts} new social posts since the previous week`,
    });
  }
  selected.sort((a, b) => b.score - a.score);
  const score = selected.reduce((sum, signal) => sum + signal.score, 0);
  return {
    pdgaNumber: candidate.pdgaNumber,
    slug: candidate.slug,
    name: candidate.name,
    hometown: candidate.hometown,
    state: candidate.state,
    rating: candidate.rating,
    division: candidate.division,
    photoUrl: candidate.photoUrl,
    hasProfile: candidate.hasProfile,
    score,
    reasons: selected.length
      ? selected.slice(0, 2).map((signal) => signal.reason)
      : [`Among the highest-rated players in ${US_STATES.find((state) => state.abbr === candidate.state)?.name ?? candidate.state}`],
  };
}

function topFive(players: Scored[]): FeaturedPlayer[] {
  return [...players]
    .sort((a, b) => b.score - a.score || b.rating - a.rating || a.pdgaNumber.localeCompare(b.pdgaNumber))
    .slice(0, 5)
    .map(({ score, ...player }) => {
      void score;
      return player;
    });
}

async function loadRows() {
  const rows: Row[] = [];
  const select =
    "pdga_number,slug,has_profile,name:data->>name,hometown:data->>hometown,rating:data->rating,division:data->>division,photoUrl:data->>photoUrl,past:data->pastTournaments,socials:data->socials,followers:data->socialFollowers";
  for (let offset = 0; ; offset += 1000) {
    const page = await supabaseRest<Row[]>(
      `/rest/v1/players?or=(complete.eq.true,socials_searched.eq.true,has_profile.eq.true,data->pastTournaments->0.not.is.null,data->socialFollowers.not.is.null)&select=${select}&order=pdga_number.asc&limit=1000&offset=${offset}`,
    );
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

async function generate(week: string, upgrade = false): Promise<Snapshot> {
  const now = new Date();
  const weeks = await featuredWeeks();
  const previousWeek = weeks.find((item) => item < week);
  const previous = previousWeek ? await readWeek(previousWeek) : null;
  const rows = await loadRows();
  const candidates = new Map<string, Candidate>();
  const initialSocials: Record<string, SocialSnapshot> = {};

  for (const row of rows) {
    const state = stateFromHometown(row.hometown ?? "");
    if (!row.name || !state) continue;
    candidates.set(row.pdga_number, {
      pdgaNumber: row.pdga_number,
      slug: row.slug,
      name: row.name,
      hometown: row.hometown ?? "",
      state,
      rating: Number(row.rating) || 0,
      division: row.division || "",
      photoUrl: row.photoUrl ?? "",
      hasProfile: Boolean(row.has_profile),
      results: (Array.isArray(row.past) ? row.past : [])
        .filter((event) => event && event.date)
        .map((event) => ({
          event: event.name,
          date: event.date,
          tier: event.tier ?? "",
          place: String(event.place ?? ""),
        })),
    });
    const social = storedSocials(row.socials, row.followers);
    if (Object.keys(social).length) initialSocials[row.pdga_number] = social;
  }

  const [collected, socials] = await Promise.all([
    collectRecentFeaturedResults(now),
    refreshFeaturedSocials(initialSocials, previous?.socials ?? {}).catch((error) => {
      console.error("Could not refresh featured player social data:", error);
      return initialSocials;
    }),
  ]);

  const cutoff = new Date(now.getTime() - 30 * DAY).toISOString().slice(0, 10);
  const recentSeen = new Set<string>();
  const recent = [...collected, ...(previous?.recent ?? [])].filter((result) => {
    const key = `${result.pdgaNumber}|${result.event}|${result.date}`;
    if (result.date < cutoff || recentSeen.has(key)) return false;
    recentSeen.add(key);
    return true;
  });
  const missing = [...new Set(recent.map((result) => result.pdgaNumber))].filter((id) => !candidates.has(id));
  for (let index = 0; index < missing.length; index += 100) {
    const ids = missing.slice(index, index + 100);
    const found = await supabaseRest<Row[]>(
      `/rest/v1/players?pdga_number=in.(${ids.map(encodeURIComponent).join(",")})&select=pdga_number,slug,has_profile,name:data->>name,hometown:data->>hometown,rating:data->rating,division:data->>division,photoUrl:data->>photoUrl`,
    );
    for (const row of found) {
      const state = stateFromHometown(row.hometown ?? "");
      if (!row.name || !state) continue;
      candidates.set(row.pdga_number, {
        pdgaNumber: row.pdga_number,
        slug: row.slug,
        name: row.name,
        hometown: row.hometown ?? "",
        state,
        rating: Number(row.rating) || 0,
        division: row.division || "",
        photoUrl: row.photoUrl ?? "",
        hasProfile: Boolean(row.has_profile),
        results: [],
      });
    }
  }

  for (const result of recent) {
    let candidate = candidates.get(result.pdgaNumber);
    if (!candidate) {
      const state = stateFromHometown(result.hometown);
      if (!state) continue;
      candidate = {
        pdgaNumber: result.pdgaNumber,
        slug: "",
        name: result.name,
        hometown: result.hometown,
        state,
        rating: result.rating,
        division: result.division,
        photoUrl: "",
        hasProfile: false,
        results: [],
      };
      candidates.set(result.pdgaNumber, candidate);
    }
    candidate.results.push({ event: result.event, date: result.date, tier: result.tier, place: result.place });
  }

  for (const player of await featuredFallbackPlayers()) {
    if (candidates.has(player.pdgaNumber)) continue;
    candidates.set(player.pdgaNumber, {
      pdgaNumber: player.pdgaNumber,
      slug: player.slug,
      name: player.name,
      hometown: player.hometown,
      state: stateFromHometown(player.hometown),
      rating: Number(player.rating) || 0,
      division: player.division,
      photoUrl: player.photoUrl,
      hasProfile: Boolean(player.hasProfile),
      results: [],
    });
  }

  const scored = [...candidates.values()].map((candidate) =>
    scoreCandidate(candidate, now.getTime(), socials[candidate.pdgaNumber], previous?.socials[candidate.pdgaNumber]),
  );
  const states: Record<string, FeaturedPlayer[]> = {};
  const groups = (players: Scored[]): FeaturedGroups => ({
    pro: topFive(players.filter((player) => featuredCategory(player.division) === "pro")),
    amateur: topFive(players.filter((player) => featuredCategory(player.division) === "amateur")),
  });
  const split = { national: groups(scored), states: {} as Record<string, FeaturedGroups> };
  for (const state of US_STATES) {
    const players = scored.filter((player) => player.state === state.abbr);
    states[state.abbr] = topFive(players);
    split.states[state.abbr] = groups(players);
  }
  const snapshot: Snapshot = { week, national: topFive(scored), states, split, socials, recent };
  if (!snapshot.national.length) throw new Error("No players are available for the weekly featured list.");

  const timestamp = new Date().toISOString();
  if (upgrade) {
    await supabaseRest(`/rest/v1/scraper_jobs?id=eq.${weekId(week)}&kind=eq.${KIND}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ result: snapshot, updated_at: timestamp }),
    });
    cache.set(week, snapshot);
    return snapshot;
  }
  await supabaseRest("/rest/v1/scraper_jobs?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify({
      id: weekId(week),
      kind: KIND,
      status: "done",
      message: `Featured players for the week of ${week}`,
      payload: { week },
      result: snapshot,
      error: null,
      created_at: timestamp,
      updated_at: timestamp,
    }),
  });
  return (await readWeek(week)) ?? snapshot;
}

export async function getFeaturedWeek(week = featuredWeek()): Promise<Snapshot | null> {
  const existing = await readWeek(week);
  if (existing && (existing.split || week !== featuredWeek())) return existing;
  if (week !== featuredWeek()) return null;
  const pending = loading.get(week);
  if (pending) return pending;
  const promise = generate(week, Boolean(existing)).finally(() => loading.delete(week));
  loading.set(week, promise);
  return promise;
}

export async function getLocalFeatured(week: string, filters: { state: string; region: string; city: string }) {
  const snapshot = await getFeaturedWeek(week);
  if (!snapshot) return null;
  const players = await localFeaturedPlayers(filters);
  const weeks = await featuredWeeks();
  const previousWeek = weeks.find((item) => item < week);
  const previous = previousWeek ? await readWeek(previousWeek) : null;
  const now = week === featuredWeek() ? Date.now() : new Date(`${week}T00:00:00Z`).getTime() + 7 * DAY - 1;
  const recent = new Map<string, FeaturedResult[]>();
  for (const result of snapshot.recent) {
    const list = recent.get(result.pdgaNumber) ?? [];
    list.push(result);
    recent.set(result.pdgaNumber, list);
  }
  const scored = players.map((player) =>
    scoreCandidate(
      {
        pdgaNumber: player.pdgaNumber,
        slug: player.slug,
        name: player.name,
        hometown: player.hometown,
        state: stateFromHometown(player.hometown),
        rating: Number(player.rating) || 0,
        division: player.division || "",
        photoUrl: player.photoUrl,
        hasProfile: Boolean(player.hasProfile),
        results: [
          ...(player.pastTournaments ?? []).filter((event) => event && event.date).map((event) => ({
            event: event.name,
            date: event.date,
            tier: event.tier ?? "",
            place: String(event.place ?? ""),
          })),
          ...(recent.get(player.pdgaNumber) ?? []).map((result) => ({
            event: result.event,
            date: result.date,
            tier: result.tier,
            place: String(result.place ?? ""),
          })),
        ],
      },
      now,
      snapshot.socials[player.pdgaNumber] ?? storedSocials(player.socials, player.socialFollowers),
      previous?.socials[player.pdgaNumber],
    ),
  );
  return {
    players: topFive(scored),
    groups: {
      pro: topFive(scored.filter((player) => featuredCategory(player.division) === "pro")),
      amateur: topFive(scored.filter((player) => featuredCategory(player.division) === "amateur")),
    },
  };
}

export async function findFeaturedPlayer(pdgaNumber: string) {
  for (const week of await featuredWeeks()) {
    const snapshot = await readWeek(week);
    if (!snapshot) continue;
    const lists = [
      snapshot.national,
      ...Object.values(snapshot.states),
      ...(snapshot.split
        ? [snapshot.split.national, ...Object.values(snapshot.split.states)].flatMap((groups) => [groups.pro, groups.amateur])
        : []),
    ];
    for (const list of lists) {
      const player = list.find((item) => item.pdgaNumber === pdgaNumber);
      if (player) {
        return {
          player,
          recent: snapshot.recent.filter((result) => result.pdgaNumber === pdgaNumber),
        };
      }
    }
  }
  return null;
}

export function startFeaturedSchedule() {
  const timerState = globalThis as typeof globalThis & { __featuredTimer?: ReturnType<typeof setInterval> };
  if (timerState.__featuredTimer) return;
  const check = () => {
    void getFeaturedWeek().catch((error) => console.error("Could not create weekly featured players:", error));
  };
  timerState.__featuredTimer = setInterval(check, 10 * 60 * 1000);
  timerState.__featuredTimer.unref?.();
  check();
}
