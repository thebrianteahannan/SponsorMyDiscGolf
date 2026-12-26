import { featuredWeek, featuredWeeks, getFeaturedWeek, getLocalFeatured } from "@/lib/weeklyFeatured";
import { regionById } from "@/lib/regions";
import { US_STATES } from "@/lib/usStates";
import { backlogToProfile } from "@/lib/playerBacklog";
import { rowToBacklog, type PlayerRow } from "@/lib/playerMap";
import { supabaseRest } from "@/lib/supabaseRest";
import { blankProfile } from "@/lib/blankProfile";
import { isPdgaPhoto } from "@/lib/playerPhoto";
import type { FeaturedPlayer } from "@/lib/featuredTypes";
import type { Division, PlayerProfile } from "@/lib/types";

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
    const region = url.searchParams.get("region") ?? "";
    const city = url.searchParams.get("city") ?? "";
    const local = region || city
      ? await getLocalFeatured(week, { state: state || regionById(region)?.state || "", region, city })
      : null;
    const players = local ? local.players : state ? snapshot.states[state] ?? [] : snapshot.national;
    const groups = local ? local.groups : state ? snapshot.split?.states[state] : snapshot.split?.national;
    const ids = [
      ...new Set(
        [...players, ...(groups ? [...groups.pro, ...groups.amateur] : [])]
          .map((player) => player.pdgaNumber.replace(/\D/g, ""))
          .filter(Boolean),
      ),
    ];
    const [weeks, rows] = await Promise.all([
      featuredWeeks(),
      ids.length
        ? supabaseRest<PlayerRow[]>(
            `/rest/v1/players?pdga_number=in.(${ids.join(",")})&select=pdga_number,slug,user_id,has_profile,complete,socials_searched,data,updated_at`,
          )
        : Promise.resolve([] as PlayerRow[]),
    ]);
    const profiles = new Map<string, PlayerProfile>();
    for (const row of rows) {
      if (row.user_id && !row.has_profile) continue;
      profiles.set(row.pdga_number, backlogToProfile(rowToBacklog(row)));
    }
    const withProfile = (player: FeaturedPlayer): FeaturedPlayer => {
      const stored = profiles.get(player.pdgaNumber);
      const source = stored ?? {
        ...blankProfile(),
        id: `pdga-${player.pdgaNumber}`,
        name: player.name,
        hometown: player.hometown,
        photoUrl: isPdgaPhoto(player.photoUrl) ? player.photoUrl : "",
        pdgaNumber: player.pdgaNumber,
        rating: player.rating,
        highestRating: player.rating,
        division: (player.division || "") as Division,
        bio: player.reasons.join(". "),
        isUserProfile: false,
        hasProfile: false,
      };
      return {
        ...player,
        photoUrl: source.photoUrl,
        profile: {
          ...blankProfile(),
          id: source.id,
          slug: encodeURIComponent(player.slug || `pdga-${player.pdgaNumber}`),
          name: source.name,
          photoUrl: source.photoUrl,
          hometown: source.hometown,
          region: source.region,
          bio: source.bio,
          pdgaNumber: source.pdgaNumber,
          rating: source.rating,
          highestRating: source.highestRating,
          division: source.division,
          tournamentsPlayedThisYear: source.tournamentsPlayedThisYear || 0,
          upcomingTournaments: source.upcomingTournaments ?? [],
          pastTournaments: source.pastTournaments ?? [],
          accomplishments: source.accomplishments ?? [],
          socials: source.socials,
          socialFollowers: source.socialFollowers,
          paymentMethods: undefined,
          isUserProfile: false,
          hasProfile: source.hasProfile,
        },
      };
    };
    return Response.json(
      {
        week,
        currentWeek,
        weeks,
        state,
        players: players.map(withProfile),
        groups: groups ? { pro: groups.pro.map(withProfile), amateur: groups.amateur.map(withProfile) } : groups,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Could not load featured players:", error);
    return Response.json({ error: "Could not load featured players." }, { status: 500 });
  }
}
