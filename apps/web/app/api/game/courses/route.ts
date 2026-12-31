import { createHash } from "node:crypto";
import { FEATURED_COURSES, LIMONA_ID, generateCourse, searchCourses, validCourseId } from "@/lib/game/courses";
import type { GameCourse } from "@/lib/game/holes";
import { rateLimit, requestIp } from "@/lib/securityStore";
import { supabaseRest } from "@/lib/supabaseRest";

const KIND = "game-course";
const pending = new Map<string, Promise<{ course: GameCourse; generated: boolean }>>();

function recordId(id: string) {
  const h = createHash("sha256").update(`smdg-game-course-${id}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

async function readCourse(id: string): Promise<GameCourse | null> {
  const rows = await supabaseRest<Array<{ result: GameCourse | null }>>(
    `/rest/v1/scraper_jobs?id=eq.${recordId(id)}&kind=eq.${KIND}&select=result`,
  );
  return rows?.[0]?.result ?? null;
}

export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    const rows = await supabaseRest<Array<{ result: GameCourse | null }>>(
      `/rest/v1/scraper_jobs?kind=eq.${KIND}&select=result&order=created_at.desc&limit=100`,
    );
    const saved = (rows ?? []).flatMap((r) => r.result ? [{
      id: r.result.id,
      name: r.result.name,
      location: r.result.location,
    }] : []);
    if (!query) return Response.json({ courses: FEATURED_COURSES, saved });
    if (query.length < 2 || query.length > 100) {
      return Response.json({ error: "Enter a course, park, or city name." }, { status: 400 });
    }
    if (!rateLimit(`game-search-${requestIp(request)}`, 30, 10 * 60 * 1000)) {
      return Response.json({ error: "Too many searches. Try again in a few minutes." }, { status: 429 });
    }
    const courses = await searchCourses(query);
    return Response.json({ courses, saved });
  } catch {
    return Response.json({ error: "Could not load courses. Please try again." }, { status: 502 });
  }
}

export async function POST(request: Request) {
  try {
    const text = await request.text();
    if (text.length > 2000) return Response.json({ error: "Invalid course request." }, { status: 413 });
    let body: { id?: unknown; location?: unknown };
    try {
      body = JSON.parse(text);
    } catch {
      return Response.json({ error: "Invalid course request." }, { status: 400 });
    }
    if (!body || !validCourseId(body.id)) {
      return Response.json({ error: "Choose a valid course." }, { status: 400 });
    }
    const id = body.id;
    if (id === LIMONA_ID) {
      const generated = await generateCourse(id);
      const location = FEATURED_COURSES.find((course) => course.id === id)?.location ?? "";
      const course: GameCourse = { id, ...generated, location, createdAt: new Date().toISOString() };
      try {
        const saved = await readCourse(id);
        if (saved) {
          await supabaseRest(`/rest/v1/scraper_jobs?id=eq.${recordId(id)}&kind=eq.${KIND}`, {
            method: "PATCH",
            headers: { Prefer: "return=minimal" },
            body: JSON.stringify({ result: course, updated_at: course.createdAt }),
          });
        }
      } catch {
        // The live Limona layout still plays if the saved map cannot be updated.
      }
      return Response.json({ course, generated: true });
    }
    const existing = await readCourse(id);
    if (existing) return Response.json({ course: existing, generated: false });

    let task = pending.get(id);
    if (!task) {
      if (!rateLimit(`game-generate-${requestIp(request)}`, 15, 10 * 60 * 1000)) {
        return Response.json({ error: "Too many new courses. Try again in a few minutes." }, { status: 429 });
      }
      const location = FEATURED_COURSES.find((c) => c.id === id)?.location
        ?? (typeof body.location === "string" ? body.location.slice(0, 150) : "");
      task = (async () => {
        const generated = await generateCourse(id);
        const course: GameCourse = { id, ...generated, location, createdAt: new Date().toISOString() };
        await supabaseRest("/rest/v1/scraper_jobs?on_conflict=id", {
          method: "POST",
          headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
          body: JSON.stringify({
            id: recordId(id),
            kind: KIND,
            status: "done",
            message: "",
            payload: {},
            result: course,
            updated_at: course.createdAt,
          }),
        });
        return { course: (await readCourse(id)) ?? course, generated: true };
      })();
      pending.set(id, task);
    }
    try {
      return Response.json(await task);
    } finally {
      if (pending.get(id) === task) pending.delete(id);
    }
  } catch {
    return Response.json({ error: "Could not generate this course. Please try again." }, { status: 502 });
  }
}
