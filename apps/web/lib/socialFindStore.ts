import { supabaseRest } from "@/lib/supabaseRest";
import type { SocialFindAccount, SocialFindCatalog, SocialFindProgress } from "@/lib/socialFindTypes";

type CatalogRow = {
  id: string;
  payload?: { running?: boolean; message?: string; progress?: SocialFindProgress };
  result?: { accounts?: SocialFindAccount[] } | null;
  updated_at?: string;
};

const EMPTY: SocialFindCatalog = {
  running: false,
  message: "",
  updatedAt: "",
  accounts: [],
};

async function catalogRow() {
  const rows = await supabaseRest<CatalogRow[]>(
    "/rest/v1/scraper_jobs?kind=eq.social-catalog&order=updated_at.desc&limit=1&select=id,payload,result,updated_at",
  );
  return rows[0] ?? null;
}

export async function readSocialFindCatalog(): Promise<SocialFindCatalog> {
  const row = await catalogRow();
  if (!row) return EMPTY;
  return {
    running: Boolean(row.payload?.running),
    message: row.payload?.message ?? "",
    updatedAt: row.updated_at ?? "",
    accounts: row.result?.accounts ?? [],
    ...(row.payload?.progress ? { progress: row.payload.progress } : {}),
  };
}

export async function writeSocialFindCatalog(catalog: SocialFindCatalog) {
  const row = await catalogRow();
  const body = {
    kind: "social-catalog",
    status: "done",
    message: catalog.message,
    payload: {
      running: catalog.running,
      message: catalog.message,
      ...((catalog.progress ?? row?.payload?.progress) ? { progress: catalog.progress ?? row?.payload?.progress } : {}),
    },
    result: { accounts: catalog.accounts },
    error: null,
    updated_at: new Date().toISOString(),
  };
  if (!row) {
    await supabaseRest("/rest/v1/scraper_jobs", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(body),
    });
    return;
  }
  await supabaseRest(`/rest/v1/scraper_jobs?id=eq.${encodeURIComponent(row.id)}`, {
    method: "PATCH",
    headers: { Prefer: "return=minimal" },
    body: JSON.stringify(body),
  });
}

export async function queuedSocialFindJob() {
  const rows = await supabaseRest<Array<{ id: string; status: string }>>(
    "/rest/v1/scraper_jobs?kind=eq.social-discover&status=in.(queued,running)&order=created_at.desc&limit=1&select=id,status",
  );
  return rows[0] ?? null;
}
