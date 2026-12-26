import { createHash, randomUUID } from "node:crypto";
import { securityLock } from "@/lib/securityStore";
import { parseSpinDye, type SavedSpinDye } from "@/lib/spinDye";
import { getAuthUser } from "@/lib/supabaseAuth";
import { supabaseRest } from "@/lib/supabaseRest";

const KIND = "spin-dye-collection";

function collectionId(userId: string) {
  const h = createHash("sha256").update(`smdg-spin-dyes-${userId}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

async function authenticate(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return token ? getAuthUser(token) : null;
}

async function readCollection(userId: string): Promise<SavedSpinDye[]> {
  const rows = await supabaseRest<Array<{ result: { discs?: SavedSpinDye[] } | null }>>(
    `/rest/v1/scraper_jobs?id=eq.${collectionId(userId)}&kind=eq.${KIND}&select=result`,
  );
  return rows?.[0]?.result?.discs ?? [];
}

async function writeCollection(userId: string, discs: SavedSpinDye[]) {
  await supabaseRest("/rest/v1/scraper_jobs?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      id: collectionId(userId),
      kind: KIND,
      status: "done",
      message: "",
      payload: {},
      result: { discs },
      updated_at: new Date().toISOString(),
    }),
  });
}

export async function GET(request: Request) {
  try {
    const user = await authenticate(request);
    if (!user) return Response.json({ error: "Log in to view your disc collection." }, { status: 401 });
    return Response.json({ discs: await readCollection(user.id) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Could not load your disc collection." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await authenticate(request);
    if (!user) return Response.json({ error: "Log in to save discs to your collection." }, { status: 401 });
    const text = await request.text();
    if (text.length > 10000) return Response.json({ error: "This disc design is too large." }, { status: 413 });
    let body: { action?: string; id?: string; name?: unknown; design?: unknown };
    try {
      body = JSON.parse(text);
    } catch {
      return Response.json({ error: "Invalid disc request." }, { status: 400 });
    }
    if (!body || typeof body !== "object") return Response.json({ error: "Invalid disc request." }, { status: 400 });

    return await securityLock(async () => {
      const discs = await readCollection(user.id);
      if (body.action === "delete") {
        const next = discs.filter((disc) => disc.id !== body.id);
        await writeCollection(user.id, next);
        return Response.json({ discs: next });
      }
      if (body.action !== "save") return Response.json({ error: "Invalid disc request." }, { status: 400 });
      const design = parseSpinDye(body.design);
      if (!design) return Response.json({ error: "Invalid disc design." }, { status: 400 });
      if (discs.length >= 100) {
        return Response.json({ error: "Your collection is full. Remove a disc before saving another." }, { status: 400 });
      }
      const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
      const disc: SavedSpinDye = {
        id: randomUUID(),
        name: name || `Spin dye ${discs.length + 1}`,
        createdAt: new Date().toISOString(),
        design,
      };
      const next = [disc, ...discs];
      await writeCollection(user.id, next);
      return Response.json({ discs: next, saved: disc });
    });
  } catch {
    return Response.json({ error: "Could not update your disc collection." }, { status: 500 });
  }
}
