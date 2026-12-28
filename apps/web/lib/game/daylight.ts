const RAD = Math.PI / 180;
const DAY = 86400000;

/** Approximate latitude and longitude for common time zones. */
const ZONES: Record<string, [number, number]> = {
  "America/New_York": [36, -78], "America/Detroit": [42.3, -83], "America/Toronto": [43.7, -79.4],
  "America/Chicago": [38, -92], "America/Denver": [39.7, -105], "America/Phoenix": [33.4, -112.1],
  "America/Los_Angeles": [37, -120], "America/Anchorage": [61.2, -149.9], "Pacific/Honolulu": [21.3, -157.9],
  "America/Vancouver": [49.3, -123.1], "America/Edmonton": [53.5, -113.5], "America/Winnipeg": [49.9, -97.1],
  "America/Halifax": [44.6, -63.6], "America/St_Johns": [47.6, -52.7], "America/Mexico_City": [19.4, -99.1],
  "America/Bogota": [4.7, -74.1], "America/Lima": [-12, -77], "America/Santiago": [-33.4, -70.7],
  "America/Sao_Paulo": [-23.5, -46.6], "America/Argentina/Buenos_Aires": [-34.6, -58.4], "America/Puerto_Rico": [18.4, -66.1],
  "America/Boise": [43.6, -116.2], "America/Indiana/Indianapolis": [39.8, -86.2], "America/Kentucky/Louisville": [38.3, -85.8],
  "Europe/London": [51.5, -0.1], "Europe/Dublin": [53.3, -6.3], "Europe/Lisbon": [38.7, -9.1], "Europe/Madrid": [40.4, -3.7],
  "Europe/Paris": [48.9, 2.4], "Europe/Berlin": [52.5, 13.4], "Europe/Rome": [41.9, 12.5], "Europe/Amsterdam": [52.4, 4.9],
  "Europe/Brussels": [50.8, 4.4], "Europe/Zurich": [47.4, 8.5], "Europe/Vienna": [48.2, 16.4], "Europe/Prague": [50.1, 14.4],
  "Europe/Warsaw": [52.2, 21], "Europe/Stockholm": [59.3, 18.1], "Europe/Oslo": [59.9, 10.8], "Europe/Copenhagen": [55.7, 12.6],
  "Europe/Helsinki": [60.2, 24.9], "Europe/Tallinn": [59.4, 24.8], "Europe/Riga": [56.9, 24.1], "Europe/Vilnius": [54.7, 25.3],
  "Europe/Athens": [38, 23.7], "Europe/Istanbul": [41, 29], "Europe/Moscow": [55.8, 37.6], "Europe/Kyiv": [50.5, 30.5],
  "Atlantic/Reykjavik": [64.1, -21.9], "Africa/Johannesburg": [-26.2, 28], "Africa/Cairo": [30, 31.2], "Africa/Lagos": [6.5, 3.4],
  "Africa/Nairobi": [-1.3, 36.8], "Asia/Dubai": [25.2, 55.3], "Asia/Kolkata": [22, 78], "Asia/Calcutta": [22, 78],
  "Asia/Bangkok": [13.8, 100.5], "Asia/Singapore": [1.35, 103.8], "Asia/Jakarta": [-6.2, 106.8], "Asia/Manila": [14.6, 121],
  "Asia/Shanghai": [31.2, 121.5], "Asia/Hong_Kong": [22.3, 114.2], "Asia/Taipei": [25, 121.6], "Asia/Seoul": [37.6, 127],
  "Asia/Tokyo": [35.7, 139.7], "Australia/Perth": [-32, 115.9], "Australia/Adelaide": [-34.9, 138.6], "Australia/Brisbane": [-27.5, 153],
  "Australia/Sydney": [-33.9, 151.2], "Australia/Melbourne": [-37.8, 145], "Pacific/Auckland": [-36.8, 174.8],
};

const REGIONS: Record<string, number> = { America: 35, US: 38, Canada: 48, Europe: 50, Asia: 30, Africa: 8, Australia: -32, Pacific: -15, Atlantic: 40, Indian: -10, Antarctica: -70 };

/** Where the player roughly is, judged from their device's time zone. */
export function localPlace(now = new Date()) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  const known = ZONES[zone];
  if (known) return { lat: known[0], lon: known[1] };
  const year = now.getFullYear();
  const standard = Math.max(new Date(year, 0, 1).getTimezoneOffset(), new Date(year, 6, 1).getTimezoneOffset());
  return { lat: REGIONS[zone.split("/")[0]] ?? 38, lon: -standard / 4 };
}

/** Sun elevation and compass azimuth (radians, clockwise from north). */
export function sunPosition(time: number, lat: number, lon: number) {
  const d = time / DAY - 0.5 + 2440588 - 2451545;
  const tilt = 23.4397 * RAD;
  const m = RAD * (357.5291 + 0.98560028 * d);
  const center = RAD * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
  const l = m + center + 102.9372 * RAD + Math.PI;
  const dec = Math.asin(Math.sin(tilt) * Math.sin(l));
  const ra = Math.atan2(Math.sin(l) * Math.cos(tilt), Math.cos(l));
  const phi = lat * RAD;
  const h = RAD * (280.16 + 360.9856235 * d) + lon * RAD - ra;
  const elevation = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(h));
  const azimuth = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) + Math.PI;
  return { elevation, azimuth, morning: Math.sin(h) < 0 };
}

/** The sunrise or sunset closest to the given time. */
export function nearestHorizon(time: number, lat: number, lon: number) {
  const step = 10 * 60000;
  let prev = sunPosition(time - DAY / 2, lat, lon);
  let best: { time: number; azimuth: number } | null = null;
  for (let t = time - DAY / 2 + step; t <= time + DAY / 2; t += step) {
    const next = sunPosition(t, lat, lon);
    if ((prev.elevation < 0) !== (next.elevation < 0) && (!best || Math.abs(t - time) < Math.abs(best.time - time))) best = { time: t, azimuth: next.azimuth };
    prev = next;
  }
  return best;
}
