const SKIP_EMAIL_DOMAIN =
  /@(pdga\.com|facebook\.com|fb\.com|instagram\.com|youtube\.com|tiktok\.com|google\.com|gstatic\.com|sentry\.io|wixpress\.com|example\.com|email\.com)$/i;

function decodeEmailText(value: string) {
  return value
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&#064;/g, "@")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\[at\]|\(at\)/gi, "@")
    .replace(/\[dot\]|\(dot\)/gi, ".");
}

export function isPlausibleEmail(value: string, name = "") {
  const email = value.trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) return false;
  if (SKIP_EMAIL_DOMAIN.test(email)) return false;
  if (/noreply|no-reply|donotreply|privacy@|support@/i.test(email)) return false;
  const [local, domain] = email.split("@");
  if (!local || !domain || /^u[0-9a-f]{4}$/i.test(local)) return false;
  const nameDomain = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, ".");
  if (nameDomain && domain === nameDomain) return false;
  return true;
}

export function extractPublicEmail(html: string, name = "") {
  const decoded = decodeEmailText(html);
  const mailto = decoded.match(/mailto:([^"'?\s>]+)/i)?.[1] ?? "";
  const matches = [mailto, ...[...decoded.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((match) => match[0])];
  for (const raw of matches) {
    const email = raw.trim().replace(/^mailto:/i, "").split("?")[0]?.toLowerCase() ?? "";
    if (isPlausibleEmail(email, name)) return email;
  }
  return "";
}
