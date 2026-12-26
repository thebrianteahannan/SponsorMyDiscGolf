import { featuredWeek, featuredWeeks, getFeaturedWeek } from "@/lib/weeklyFeatured";
import { US_STATES } from "@/lib/usStates";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const currentWeek = featuredWeek();
  const week = url.searchParams.get("week") || currentWeek;
  const state = (url.searchParams.get("state") ?? "").toUpperCase();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(week)) {
    return Response.json({ error: "Invalid week." }, { status: 400 });
  }
  if (state && !US_STATES.some((item) => item.abbr === state)) {
    return Response.json({ error: "Invalid state." }, { status: 400 });
  }
  try {
    const snapshot = await getFeaturedWeek(week);
    if (!snapshot) return Response.json({ error: "No featured players were saved for that week." }, { status: 404 });
    const weeks = await featuredWeeks();
    return Response.json(
      {
        week,
        currentWeek,
        weeks,
        state,
        players: state ? snapshot.states[state] ?? [] : snapshot.national,
        groups: state ? snapshot.split?.states[state] : snapshot.split?.national,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Could not load featured players:", error);
    return Response.json({ error: "Could not load featured players." }, { status: 500 });
  }
}
