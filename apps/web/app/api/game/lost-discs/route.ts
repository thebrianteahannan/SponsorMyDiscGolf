import { createHash } from "node:crypto";
import { rateLimit } from "@/lib/securityStore";
import { supabaseRest } from "@/lib/supabaseRest";
import type { LostDisc } from "@/lib/game/stuckDisc";

const KIND = "game-lost-disc";
const NOTE = "game-lost-note";
const HEX = /^#[0-9a-fA-F]{6}$/;

function rowId(id: string) {
  const h = createHash("sha256").update(`smdg-lost-${id}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

function text(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function parseDisc(value: unknown): LostDisc | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<LostDisc>;
  const id = text(v.id, 80), holeId = text(v.holeId, 100), ownerId = text(v.ownerId, 80), ownerName = text(v.ownerName, 40) || "A player";
  if (!id || !holeId || !ownerId || !Number.isInteger(v.tree) || v.tree! < 0 || v.tree! > 4000) return null;
  if (typeof v.height !== "number" || !Number.isFinite(v.height) || v.height < 0.5 || v.height > 40) return null;
  if (typeof v.color !== "string" || !HEX.test(v.color)) return null;
  return { id, holeId, ownerId, ownerName, tree: v.tree!, height: v.height, color: v.color, createdAt: text(v.createdAt, 40) || new Date().toISOString() };
}

async function discsFor(holeId: string) {
  const rows = await supabaseRest<Array<{ result: LostDisc }>>(
    `/rest/v1/scraper_jobs?kind=eq.${KIND}&payload->>holeId=eq.${encodeURIComponent(holeId)}&select=result&order=created_at.desc&limit=40`,
  );
  return (rows ?? []).map((row) => row.result).filter((d) => d?.id);
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const hole = text(url.searchParams.get("hole"), 100);
    const owner = text(url.searchParams.get("owner"), 80);
    if (hole) return Response.json({ discs: await discsFor(hole) }, { headers: { "Cache-Control": "private, no-store" } });
    if (!owner) return Response.json({ error: "Missing hole." }, { status: 400 });
    const rows = await supabaseRest<Array<{ id: string; result: { text: string } }>>(
      `/rest/v1/scraper_jobs?kind=eq.${NOTE}&payload->>ownerId=eq.${encodeURIComponent(owner)}&select=id,result&order=created_at.desc&limit=8`,
    );
    const notes = (rows ?? []).map((row) => ({ id: row.id, text: row.result?.text ?? "" })).filter((n) => n.text);
    return Response.json({ notes }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Could not load lost discs." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    if (!rateLimit("game-lost-disc", 40, 60 * 60 * 1000)) return Response.json({ error: "Too many requests." }, { status: 429 });
    const disc = parseDisc(await request.json().catch(() => null));
    if (!disc) return Response.json({ error: "Invalid disc." }, { status: 400 });
    const existing = await discsFor(disc.holeId);
    if (existing.some((d) => d.id === disc.id)) return Response.json({ disc });
    if (existing.length >= 12) {
      const oldest = existing[existing.length - 1];
      await supabaseRest(`/rest/v1/scraper_jobs?id=eq.${rowId(oldest.id)}&kind=eq.${KIND}`, { method: "DELETE" });
    }
    await supabaseRest("/rest/v1/scraper_jobs?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({
        id: rowId(disc.id), kind: KIND, status: "done", message: "",
        payload: { holeId: disc.holeId, ownerId: disc.ownerId },
        result: disc, created_at: disc.createdAt, updated_at: new Date().toISOString(),
      }),
    });
    return Response.json({ disc });
  } catch {
    return Response.json({ error: "Could not save the lost disc." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json().catch(() => null) as { id?: string; finderId?: string; finderName?: string } | null;
    const id = text(body?.id, 80), finderId = text(body?.finderId, 80), finderName = text(body?.finderName, 40) || "A player";
    if (!id || !finderId) return Response.json({ error: "Invalid disc." }, { status: 400 });
    const rows = await supabaseRest<Array<{ result: LostDisc }>>(`/rest/v1/scraper_jobs?id=eq.${rowId(id)}&kind=eq.${KIND}&select=result`);
    const disc = rows?.[0]?.result;
    if (!disc) return Response.json({ error: "That disc is already gone." }, { status: 404 });
    await supabaseRest(`/rest/v1/scraper_jobs?id=eq.${rowId(id)}&kind=eq.${KIND}`, { method: "DELETE" });
    if (disc.ownerId !== finderId) {
      const noteId = rowId(`note-${id}-${finderId}`);
      await supabaseRest("/rest/v1/scraper_jobs?on_conflict=id", {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify({
          id: noteId, kind: NOTE, status: "done", message: "",
          payload: { ownerId: disc.ownerId },
          result: { text: `${finderName} found your disc and returned it.` },
          created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        }),
      });
    }
    return Response.json({ returned: disc.ownerId !== finderId });
  } catch {
    return Response.json({ error: "Could not return the disc." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const owner = text(new URL(request.url).searchParams.get("owner"), 80);
    if (!owner) return Response.json({ error: "Missing owner." }, { status: 400 });
    await supabaseRest(`/rest/v1/scraper_jobs?kind=eq.${NOTE}&payload->>ownerId=eq.${encodeURIComponent(owner)}`, { method: "DELETE" });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Could not clear the notice." }, { status: 500 });
  }
}
