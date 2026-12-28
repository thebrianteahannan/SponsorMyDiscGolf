import { FEATURED_COURSES, validCourseId } from "@/lib/game/courses";
import { weatherFromSymbol, type Weather } from "@/lib/game/weather";
import { rateLimit, requestIp } from "@/lib/securityStore";

const UA = "SponsorMyDiscGolf/1.0 https://sponsormydiscgolf.com";
const places = new Map<string, { lat: number; lon: number }>();
const forecasts = new Map<string, { expires: number; weather: Weather }>();

type Entry = {
  time: string;
  data: {
    instant: { details: { air_temperature?: number } };
    next_1_hours?: { summary: { symbol_code: string }; details?: { precipitation_amount?: number } };
    next_6_hours?: { summary: { symbol_code: string }; details?: { precipitation_amount?: number } };
  };
};

async function placeOf(id: string) {
  const featured = FEATURED_COURSES.find((c) => c.id === id);
  if (featured) return featured;
  const known = places.get(id);
  if (known) return known;
  const [type, osm] = id.split("-");
  const response = await fetch(`https://nominatim.openstreetmap.org/lookup?osm_ids=${type[0].toUpperCase()}${osm}&format=jsonv2`, {
    headers: { "User-Agent": UA },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Location lookup failed");
  const [found] = (await response.json()) as Array<{ lat: string; lon: string }>;
  if (!found) return null;
  const place = { lat: Number(found.lat), lon: Number(found.lon) };
  if (places.size > 500) places.clear();
  places.set(id, place);
  return place;
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("course");
  if (!validCourseId(id)) return Response.json({ error: "Choose a valid course." }, { status: 400 });
  const cached = forecasts.get(id);
  if (cached && cached.expires > Date.now()) {
    const place = await placeOf(id).catch(() => null);
    return Response.json({ weather: cached.weather, lat: place?.lat, lon: place?.lon });
  }
  if (!rateLimit(`game-weather-${requestIp(request)}`, 60, 10 * 60 * 1000)) {
    return Response.json({ weather: cached?.weather ?? null }, { status: 429 });
  }
  try {
    const place = await placeOf(id);
    if (!place) return Response.json({ weather: null });
    const params = new URLSearchParams({ lat: place.lat.toFixed(3), lon: place.lon.toFixed(3) });
    const response = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?${params}`, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Weather lookup failed");
    const data = (await response.json()) as { properties: { timeseries: Entry[] } };
    const series = data.properties.timeseries;
    const now = Date.now();
    const entry = series.filter((e) => Date.parse(e.time) <= now).at(-1) ?? series[0];
    const next = entry.data.next_1_hours ?? entry.data.next_6_hours;
    const weather = weatherFromSymbol(
      next?.summary.symbol_code ?? "clearsky",
      entry.data.instant.details.air_temperature ?? 15,
      next?.details?.precipitation_amount ?? 0,
    );
    const expires = Date.parse(response.headers.get("expires") ?? "");
    if (forecasts.size > 500) forecasts.clear();
    forecasts.set(id, { expires: Math.max(now + 10 * 60 * 1000, Number.isFinite(expires) ? expires : 0), weather });
    return Response.json({ weather, lat: place.lat, lon: place.lon });
  } catch {
    const place = await placeOf(id).catch(() => null);
    return Response.json({ weather: cached?.weather ?? null, lat: place?.lat, lon: place?.lon }, { status: cached ? 200 : 502 });
  }
}
