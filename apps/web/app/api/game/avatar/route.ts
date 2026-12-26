import { createHash } from "node:crypto";
import { parseAvatar, type Avatar } from "@/lib/game/avatar";
import { getBacklogBySlug } from "@/lib/playerBacklog";
import { getAuthUser } from "@/lib/supabaseAuth";
import { supabaseRest } from "@/lib/supabaseRest";

const KIND = "game-avatar";

function avatarId(userId: string) {
  const h = createHash("sha256").update(`smdg-game-avatar-${userId}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

async function authenticate(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return token ? getAuthUser(token) : null;
}

async function readAvatar(userId: string): Promise<Avatar | null> {
  const rows = await supabaseRest<Array<{ result: { avatar?: unknown } | null }>>(
    `/rest/v1/scraper_jobs?id=eq.${avatarId(userId)}&kind=eq.${KIND}&select=result`,
  );
  return parseAvatar(rows?.[0]?.result?.avatar);
}

export async function GET(request: Request) {
  try {
    const slug = new URL(request.url).searchParams.get("slug");
    const user = await authenticate(request);
    let avatar: Avatar | null = null;
    if (slug) {
      const player = await getBacklogBySlug(slug);
      if (player?.userId && (player.hasProfile || user?.id === player.userId)) {
        avatar = await readAvatar(player.userId);
      }
    } else {
      if (!user) return Response.json({ error: "Log in to load your avatar." }, { status: 401 });
      avatar = await readAvatar(user.id);
    }
    return Response.json({ avatar }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Could not load the avatar." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await authenticate(request);
    if (!user) return Response.json({ error: "Log in to save your avatar." }, { status: 401 });
    const text = await request.text();
    if (text.length > 4000) return Response.json({ error: "Invalid avatar." }, { status: 413 });
    let avatar: Avatar | null = null;
    try {
      avatar = parseAvatar(JSON.parse(text)?.avatar);
    } catch {
      return Response.json({ error: "Invalid avatar." }, { status: 400 });
    }
    if (!avatar) return Response.json({ error: "Invalid avatar." }, { status: 400 });
    await supabaseRest("/rest/v1/scraper_jobs?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({
        id: avatarId(user.id),
        kind: KIND,
        status: "done",
        message: "",
        payload: {},
        result: { avatar },
        updated_at: new Date().toISOString(),
      }),
    });
    return Response.json({ avatar });
  } catch {
    return Response.json({ error: "Could not save your avatar." }, { status: 500 });
  }
}
