export type WeatherKind = "clear" | "cloudy" | "fog" | "rain" | "storm" | "snow";

export type Weather = {
  kind: WeatherKind;
  label: string;
  /** Celsius. */
  temperature: number;
  /** 0 to 1 strength of rain or snow. */
  intensity: number;
};

/** The real course a hole was generated from, if any. */
export function courseOfHole(holeId: string) {
  return /^((?:node|way|relation)-\d{1,16})-\d+$/.exec(holeId)?.[1] ?? null;
}

const current = new Map<string, Weather>();
const listeners = new Set<() => void>();

export const weatherFor = (holeId: string) => current.get(holeId) ?? null;

export function setWeather(holeId: string, weather: Weather | null) {
  if (weather) current.set(holeId, weather);
  else current.delete(holeId);
  listeners.forEach((l) => l());
}

export function subscribeWeather(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Maps a MET Norway weather symbol to the game's weather. */
export function weatherFromSymbol(symbol: string, temperature: number, precipitation: number): Weather {
  const s = symbol.replace(/_(day|night|polartwilight)$/, "");
  const heavy = s.startsWith("heavy"), light = s.startsWith("light");
  const intensity = Math.min(1, Math.max(light ? 0.35 : heavy ? 0.9 : 0.6, precipitation / 4));
  if (s.includes("thunder")) return { kind: "storm", label: "Thunderstorm", temperature, intensity: Math.max(0.7, intensity) };
  if (s.includes("snow")) return { kind: "snow", label: light ? "Light snow" : heavy ? "Heavy snow" : "Snow", temperature, intensity };
  if (s.includes("sleet")) return { kind: temperature <= 0 ? "snow" : "rain", label: "Sleet", temperature, intensity };
  if (s.includes("rain")) return { kind: "rain", label: light ? "Light rain" : heavy ? "Heavy rain" : "Rain", temperature, intensity };
  if (s === "fog") return { kind: "fog", label: "Fog", temperature, intensity: 0 };
  if (s === "cloudy") return { kind: "cloudy", label: "Cloudy", temperature, intensity: 0 };
  return { kind: "clear", label: s === "clearsky" ? "Clear" : "Partly cloudy", temperature, intensity: 0 };
}

const cache = new Map<string, { at: number; weather: Promise<Weather | null> }>();

export function loadWeather(course: string): Promise<Weather | null> {
  const hit = cache.get(course);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.weather;
  const weather = fetch(`/api/game/weather?course=${encodeURIComponent(course)}`)
    .then((r) => r.ok ? r.json() as Promise<{ weather: Weather | null }> : { weather: null })
    .then((d) => d.weather)
    .catch(() => null);
  cache.set(course, { at: Date.now(), weather });
  void weather.then((w) => { if (!w) cache.delete(course); });
  return weather;
}
