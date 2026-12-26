import { formatDate } from "@/lib/format";
import type { Tournament } from "@/lib/types";

export const EXPENSE_CATEGORIES = [
  { key: "entry", label: "Entry fee" },
  { key: "travel", label: "Travel" },
  { key: "lodging", label: "Lodging" },
  { key: "food", label: "Food" },
  { key: "other", label: "Other" },
] as const;

export type ExpenseKey = (typeof EXPENSE_CATEGORIES)[number]["key"];

export type FoundTournament = Tournament & {
  id: string;
  endDate: string;
  tier?: string;
  classification?: string;
};

export type DesiredTournament = FoundTournament & {
  expenses: Partial<Record<ExpenseKey, number>>;
  funded: number;
  plan: string;
  scheduled?: boolean;
};

export type TournamentPlanData = {
  tournaments: DesiredTournament[];
  plan: string;
};

export const EMPTY_PLAN: TournamentPlanData = { tournaments: [], plan: "" };

export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function easternToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function parsePdgaDates(text: string): { date: string; endDate: string } | null {
  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const parts = text.trim().split(/\s+[-–—]\s+/);
  if (parts.length > 2) return null;
  const parse = (part: string) => {
    const match = part.trim().match(/^(?:([A-Za-z]+)\s+)?(\d{1,2})(?:,?\s+(\d{4}))?$/);
    if (!match) return null;
    const month = match[1] ? months.findIndex((name) => name === match[1].toLowerCase() || name.slice(0, 3) === match[1].toLowerCase()) + 1 : 0;
    if (match[1] && !month) return null;
    return { month, day: Number(match[2]), year: match[3] ? Number(match[3]) : 0 };
  };
  const first = parse(parts[0]);
  const last = parse(parts[parts.length - 1]);
  if (!first || !last || !first.month || !last.year) return null;
  const endMonth = last.month || first.month;
  const startYear = first.year || (first.month > endMonth ? last.year - 1 : last.year);
  const iso = (year: number, month: number, day: number) =>
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const date = iso(startYear, first.month, first.day);
  const endDate = iso(last.year, endMonth, last.day);
  return validDate(date) && validDate(endDate) && endDate >= date ? { date, endDate } : null;
}

export function tournamentTotal(event: DesiredTournament) {
  return EXPENSE_CATEGORIES.reduce((sum, category) => sum + (event.expenses[category.key] ?? 0), 0);
}

export function hasExpenses(event: DesiredTournament) {
  return EXPENSE_CATEGORIES.some((category) => event.expenses[category.key] !== undefined);
}

export function money(value: number) {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function dateRange(event: { date: string; endDate?: string }) {
  if (!event.endDate || event.endDate === event.date) return formatDate(event.date);
  return `${formatDate(event.date)} – ${formatDate(event.endDate)}`;
}

export function sameTournament(a: Tournament, b: Tournament) {
  return a.name.trim().toLowerCase() === b.name.trim().toLowerCase() && a.date === b.date;
}

export function scheduledId(event: Tournament) {
  return `scheduled-${event.date}-${event.name.trim().toLowerCase()}`.slice(0, 400);
}

export function emptyDesired(event?: FoundTournament): DesiredTournament {
  return {
    id: event?.id ?? `manual-${crypto.randomUUID()}`,
    name: event?.name ?? "",
    date: event?.date ?? "",
    endDate: event?.endDate ?? "",
    location: event?.location ?? "",
    tier: event?.tier,
    classification: event?.classification,
    expenses: {},
    funded: 0,
    plan: "",
  };
}

export function validateDesired(input: unknown): DesiredTournament | null {
  if (!input || typeof input !== "object") return null;
  const value = input as Record<string, unknown>;
  const text = (key: string, max: number) => (typeof value[key] === "string" ? (value[key] as string).trim().slice(0, max) : "");
  const id = text("id", 400);
  const name = text("name", 300);
  const date = value.date;
  const endDate = value.endDate || date;
  if (!id || !name || !validDate(date) || !validDate(endDate) || endDate < date) return null;
  const amount = (raw: unknown) => typeof raw === "number" && Number.isFinite(raw) && raw >= 0 && raw <= 1000000;
  const expenses: DesiredTournament["expenses"] = {};
  if (value.expenses && typeof value.expenses === "object") {
    for (const category of EXPENSE_CATEGORIES) {
      const raw = (value.expenses as Record<string, unknown>)[category.key];
      if (raw === undefined || raw === null) continue;
      if (!amount(raw)) return null;
      expenses[category.key] = Math.round((raw as number) * 100) / 100;
    }
  }
  const funded = value.funded ?? 0;
  if (!amount(funded)) return null;
  return {
    id,
    name,
    date,
    endDate,
    location: text("location", 300),
    ...(text("tier", 20) ? { tier: text("tier", 20) } : {}),
    ...(text("classification", 30) ? { classification: text("classification", 30) } : {}),
    expenses,
    funded: Math.round((funded as number) * 100) / 100,
    plan: text("plan", 2000),
    ...(value.scheduled === true ? { scheduled: true } : {}),
  };
}
