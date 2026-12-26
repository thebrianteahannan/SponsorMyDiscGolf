export function parseCountLike(raw: string) {
  const text = raw.replace(/,/g, "").trim();
  const labeled = text.match(/([\d.]+)\s*(million|thousand|billion|[KMB])?/i);
  if (!labeled) return 0;
  const value = Number(labeled[1]);
  const unit = (labeled[2] || "").toLowerCase();
  if (unit === "thousand" || unit === "k") return Math.round(value * 1_000);
  if (unit === "million" || unit === "m") return Math.round(value * 1_000_000);
  if (unit === "billion" || unit === "b") return Math.round(value * 1_000_000_000);
  return Math.round(value);
}
