import { supabaseRest } from "@/lib/supabaseRest";

export type QuickLoadProgress = {
  running: boolean;
  year: number;
  done: number;
  total: number;
  saved: number;
  message: string;
  eventIds: string[];
  finishedAt: string;
  updatedAt: string;
};

type QuickLoadRow = {
  id: string;
  payload?: Partial<QuickLoadProgress>;
  updated_at?: string;
};

const EMPTY: QuickLoadProgress = {
  running: false,
  year: 2025,
  done: 0,
  total: 0,
  saved: 0,
  message: "",
  eventIds: [],
  finishedAt: "",
  updatedAt: "",
};

function kindFor(year: number) {
  return year === 2025 ? "quick-load-2025" : "quick-load-2026";
}

async function quickLoadRow(year: number) {
  const rows = await supabaseRest<QuickLoadRow[]>(
    `/rest/v1/scraper_jobs?kind=eq.${kindFor(year)}&order=updated_at.desc&limit=1&select=id,payload,updated_at`,
  );
  return rows[0] ?? null;
}

export async function readQuickLoadProgress(year = 2025): Promise<QuickLoadProgress> {
  const row = await quickLoadRow(year);
  if (!row?.payload) return { ...EMPTY, year };
  return {
    ...EMPTY,
    ...row.payload,
    year,
    eventIds: row.payload.eventIds ?? [],
    updatedAt: row.payload.updatedAt || row.updated_at || "",
  };
}

export async function readLastQuickLoadAt(year = 2026) {
  return (await readQuickLoadProgress(year)).finishedAt;
}

export async function writeQuickLoadProgress(year: number, patch: Partial<QuickLoadProgress>) {
  const current = await readQuickLoadProgress(year);
  const next: QuickLoadProgress = {
    ...current,
    ...patch,
    year,
    eventIds: patch.eventIds ?? current.eventIds,
    updatedAt: new Date().toISOString(),
  };
  const row = await quickLoadRow(year);
  const body = {
    kind: kindFor(year),
    status: next.running ? "running" : "done",
    message: next.message,
    payload: next,
    result: { finishedAt: next.finishedAt, saved: next.saved },
    error: null,
    updated_at: next.updatedAt,
  };
  if (!row) {
    await supabaseRest("/rest/v1/scraper_jobs", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(body),
    });
    return next;
  }
  await supabaseRest(`/rest/v1/scraper_jobs?id=eq.${encodeURIComponent(row.id)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(body),
  });
  return next;
}

export async function writeLastQuickLoadAt(year = 2026, finishedAt = new Date().toISOString()) {
  await writeQuickLoadProgress(year, { running: false, finishedAt, message: "Quick load finished." });
  return finishedAt;
}
