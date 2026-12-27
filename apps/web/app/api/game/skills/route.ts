import { accountUser } from "@/lib/claims";
import { applyProgress, parseProgress, pdgaSkill, type ProgressAction } from "@/lib/game/skills";
import { rateLimit, readRecord, securityLock, writeRecord, type Claim } from "@/lib/securityStore";
import { findPlayerByUserId, getAuthUser } from "@/lib/supabaseAuth";

const KIND = "game-skills";

async function authenticate(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return token ? getAuthUser(token) : null;
}

async function ownSkill(userId: string, email?: string) {
  const [account, claim, row] = await Promise.all([
    accountUser(userId, email),
    readRecord<Claim>("claim", userId),
    findPlayerByUserId(userId),
  ]);
  if (!account || account.sponsor) return null;
  if (claim && (claim.status === "frozen" || claim.status === "rejected" || claim.status === "removed")) return null;
  if (claim && claim.status === "pending" && (!row || claim.recovery)) return null;
  if (row && row.pdga_number !== account.profile.pdgaNumber) return null;
  return pdgaSkill(account.profile);
}

export async function GET(request: Request) {
  try {
    const user = await authenticate(request);
    if (!user) return Response.json({ error: "Log in to load your player skills." }, { status: 401 });
    const [own, progress] = await Promise.all([
      ownSkill(user.id, user.email),
      readRecord(KIND, user.id),
    ]);
    return Response.json({ own, progress: parseProgress(progress) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ error: "Could not load your player skills." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await authenticate(request);
    if (!user) return Response.json({ error: "Log in to save your player skills." }, { status: 401 });
    if (!rateLimit(`game-skills-${user.id}`, 300, 60 * 60 * 1000)) {
      return Response.json({ error: "Too many requests. Try again later." }, { status: 429 });
    }
    const text = await request.text();
    if (text.length > 2000) return Response.json({ error: "Invalid game action." }, { status: 413 });
    let body: { userId?: string; change?: ProgressAction };
    try {
      body = JSON.parse(text);
    } catch {
      return Response.json({ error: "Invalid game action." }, { status: 400 });
    }
    if (!body?.change) return Response.json({ error: "Invalid game action." }, { status: 400 });
    if (body.userId !== user.id) return Response.json({ error: "Your login changed. Reload the page." }, { status: 409 });
    const change = body.change;
    return await securityLock(async () => {
      const progress = parseProgress(await readRecord(KIND, user.id));
      let next;
      try {
        next = applyProgress(progress, change);
      } catch (error) {
        return Response.json({ error: error instanceof Error ? error.message : "Invalid game action." }, { status: 400 });
      }
      await writeRecord(KIND, user.id, next);
      return Response.json({ progress: next });
    });
  } catch {
    return Response.json({ error: "Could not save your game progress." }, { status: 500 });
  }
}
