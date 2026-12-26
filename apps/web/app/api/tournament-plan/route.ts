import { createHash } from "node:crypto";
import { EMPTY_PLAN, validateDesired, type TournamentPlanData } from "@/lib/desiredTournaments";
import { getBacklogBySlug } from "@/lib/playerBacklog";
import { findPlayerByUserId, getAuthUser } from "@/lib/supabaseAuth";
import { supabaseRest } from "@/lib/supabaseRest";
import { requestAdmin } from "@/lib/securityAuth";
import { readRecord, type Claim } from "@/lib/securityStore";

const KIND = "tournament-plan";

type Stored = { result: TournamentPlanData | null; updated_at: string };

function planId(userId: string) {
  const hex = createHash("sha256").update(`smdg-tournament-plan-${userId}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

async function authUser(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  return token ? getAuthUser(token) : null;
}

async function readPlan(userId: string): Promise<Stored | null> {
  const rows = await supabaseRest<Stored[]>(
    `/rest/v1/scraper_jobs?id=eq.${planId(userId)}&kind=eq.${KIND}&select=result,updated_at`,
  );
  return rows[0] ?? null;
}

const noStore = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  try {
    const slug = new URL(request.url).searchParams.get("slug")?.trim() ?? "";
    const user = await authUser(request);
    if (!slug) {
      if (!user) return Response.json({ error: "Log in to view your tournament plan." }, { status: 401 });
      return Response.json({ plan: (await readPlan(user.id))?.result ?? EMPTY_PLAN }, { headers: noStore });
    }
    const player = await getBacklogBySlug(slug);
    if (!player) return Response.json({ error: "Player not found." }, { status: 404 });
    if (!player.userId) return Response.json({ plan: EMPTY_PLAN }, { headers: noStore });
    if (!player.hasProfile && user?.id !== player.userId) {
      if (!(await requestAdmin(request))) {
        return Response.json({ error: "Player not found." }, { status: 404 });
      }
    }
    return Response.json({ plan: (await readPlan(player.userId))?.result ?? EMPTY_PLAN }, { headers: noStore });
  } catch {
    return Response.json({ error: "Could not load the tournament plan." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await authUser(request);
    if (!user) return Response.json({ error: "Log in to save your tournament plan." }, { status: 401 });
    const player = await findPlayerByUserId(user.id);
    if (!player) return Response.json({ error: "Create a player profile before saving tournaments." }, { status: 400 });
    const claim = await readRecord<Claim>("claim", user.id);
    if (claim && (claim.status === "frozen" || claim.status === "removed" || claim.pdgaNumber !== player.pdga_number)) {
      return Response.json({ error: "This profile cannot be changed." }, { status: 403 });
    }
    const body = (await request.json()) as {
      action?: string;
      tournament?: unknown;
      id?: string;
      plan?: unknown;
    };
    const tournament = body.action === "save" ? validateDesired(body.tournament) : null;
    if (body.action === "save" && !tournament) {
      return Response.json({ error: "Enter a tournament name, valid dates, and non-negative expenses." }, { status: 400 });
    }
    if (
      !["save", "delete", "plan"].includes(body.action ?? "") ||
      (body.action === "delete" && typeof body.id !== "string") ||
      (body.action === "plan" && typeof body.plan !== "string")
    ) {
      return Response.json({ error: "Invalid tournament plan change." }, { status: 400 });
    }

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const stored = await readPlan(user.id);
      const current = stored?.result ?? EMPTY_PLAN;
      const next: TournamentPlanData = { tournaments: [...current.tournaments], plan: current.plan };
      if (tournament) {
        const index = next.tournaments.findIndex((item) => item.id === tournament.id);
        if (index >= 0) next.tournaments[index] = tournament;
        else {
          if (next.tournaments.length >= 100) {
            return Response.json({ error: "You can save up to 100 tournaments." }, { status: 400 });
          }
          next.tournaments.push(tournament);
        }
      } else if (body.action === "delete") {
        next.tournaments = next.tournaments.filter((item) => item.id !== body.id);
      } else if (body.action === "plan") {
        next.plan = (body.plan as string).trim().slice(0, 3000);
      }
      next.tournaments.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
      const previous = stored ? Date.parse(stored.updated_at) : 0;
      const timestamp = new Date(Math.max(Date.now(), previous + 1)).toISOString();
      let written: Stored[] | null;
      if (stored) {
        written = await supabaseRest<Stored[]>(
          `/rest/v1/scraper_jobs?id=eq.${planId(user.id)}&kind=eq.${KIND}&updated_at=eq.${encodeURIComponent(stored.updated_at)}`,
          {
            method: "PATCH",
            headers: { Prefer: "return=representation" },
            body: JSON.stringify({ result: next, updated_at: timestamp }),
          },
        );
      } else {
        written = await supabaseRest<Stored[]>("/rest/v1/scraper_jobs?on_conflict=id", {
          method: "POST",
          headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
          body: JSON.stringify({
            id: planId(user.id),
            kind: KIND,
            status: "done",
            message: "Player tournament plan",
            payload: {},
            result: next,
            error: null,
            created_at: timestamp,
            updated_at: timestamp,
          }),
        });
      }
      if (written?.length) return Response.json({ plan: next }, { headers: noStore });
    }
    return Response.json({ error: "Your tournament plan changed while saving. Please try again." }, { status: 409 });
  } catch {
    return Response.json({ error: "Could not save the tournament plan." }, { status: 500 });
  }
}
