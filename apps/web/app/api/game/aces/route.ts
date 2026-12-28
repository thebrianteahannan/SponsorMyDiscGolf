import { createHash } from "node:crypto";
import { parseAce, type Ace } from "@/lib/game/aces";
import { getBacklogBySlug } from "@/lib/playerBacklog";
import { getAuthUser } from "@/lib/supabaseAuth";
import { supabaseRest } from "@/lib/supabaseRest";

const KIND = "game-ace";
const LIGHTNING = "game-lightning";
const ANIMAL = "game-animal";

async function authenticate(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return token ? getAuthUser(token) : null;
}

function aceRowId(userId: string, aceId: string) {
  const h = createHash("sha256").update(`smdg-game-ace-${userId}-${aceId}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

async function readAces(userId: string, kind = KIND): Promise<Ace[]> {
  const aces: Ace[] = [];
  for (let offset = 0; ; offset += 1000) {
    const rows = await supabaseRest<Array<{ result: Ace; hasReplay: boolean | null }>>(
      `/rest/v1/scraper_jobs?kind=eq.${kind}&payload->>userId=eq.${encodeURIComponent(userId)}&select=result,hasReplay:payload->hasReplay&order=created_at.desc,id.asc&limit=1000&offset=${offset}`,
    );
    aces.push(...(rows ?? []).map((row) => ({ ...row.result, hasReplay: Boolean(row.hasReplay) })));
    if (!rows || rows.length < 1000) break;
  }
  return aces.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function GET(request: Request) {
  try {
    const slug = new URL(request.url).searchParams.get("slug");
    const user = await authenticate(request);
    let userId: string | null = null;
    if (slug) {
      const player = await getBacklogBySlug(slug);
      if (player?.userId && (player.hasProfile || user?.id === player.userId)) userId = player.userId;
    } else {
      if (!user) return Response.json({ error: "Log in to view your aces." }, { status: 401 });
      userId = user.id;
    }
    const aceId = new URL(request.url).searchParams.get("ace");
    const asked = new URL(request.url).searchParams.get("kind");
    const kind = asked === "lightning" ? LIGHTNING : asked === "animal" ? ANIMAL : KIND;
    if (aceId) {
      const rows = userId
        ? await supabaseRest<Array<{ replay: Ace["replay"] | null }>>(
            `/rest/v1/scraper_jobs?id=eq.${aceRowId(userId, aceId)}&kind=eq.${kind}&select=replay:payload->replay`,
          )
        : [];
      const replay = rows?.[0]?.replay;
      if (!replay) return Response.json({ error: "Replay is unavailable for this ace." }, { status: 404 });
      return Response.json({ replay }, { headers: { "Cache-Control": "private, no-store" } });
    }
    return Response.json(
      { aces: userId ? await readAces(userId, kind) : [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json({ error: "Could not load aces." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await authenticate(request);
    if (!user) return Response.json({ error: "Log in to save your aces." }, { status: 401 });
    const text = await request.text();
    if (text.length > 500000) return Response.json({ error: "Invalid ace." }, { status: 413 });
    let ace: Ace | null = null;
    let expectedUser: unknown;
    try {
      const body = JSON.parse(text);
      ace = parseAce(body?.ace);
      expectedUser = body?.userId;
    } catch {
      return Response.json({ error: "Invalid ace." }, { status: 400 });
    }
    if (!ace) return Response.json({ error: "Invalid ace." }, { status: 400 });
    if (expectedUser !== user.id) return Response.json({ error: "Your login changed. Try again." }, { status: 409 });

    const id = aceRowId(user.id, ace.id);
    const { replay, ...summary } = ace;
    await supabaseRest("/rest/v1/scraper_jobs?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({
        id,
        kind: ace.lightning ? LIGHTNING : ace.animal ? ANIMAL : KIND,
        status: "done",
        message: "",
        payload: { userId: user.id, ...(replay ? { replay, hasReplay: true } : {}) },
        result: summary,
        created_at: ace.createdAt,
        updated_at: new Date().toISOString(),
      }),
    });
    return Response.json({ ace: summary });
  } catch {
    return Response.json({ error: "Could not save your ace." }, { status: 500 });
  }
}
