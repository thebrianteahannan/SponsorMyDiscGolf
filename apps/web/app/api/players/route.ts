import { requestAdmin } from "@/lib/securityAuth";
import { publicPlayers } from "@/lib/claims";
import { getAuthUser } from "@/lib/supabaseAuth";
import {
  backlogToProfile,
  getBacklogBySlug,
  getBacklogPlayer,
  listPublicPlayers,
  type BacklogPlayer,
} from "@/lib/playerBacklog";
import { blankProfile } from "@/lib/blankProfile";
import { isPdgaPhoto } from "@/lib/playerPhoto";
import type { Division } from "@/lib/types";

async function privileged(request: Request, player: BacklogPlayer, admin: boolean) {
  if (admin) return true;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token || !player.userId) return false;
  const user = await getAuthUser(token);
  return user?.id === player.userId;
}

async function playerResponse(request: Request, player: BacklogPlayer | null, admin: boolean) {
  if (!player) return Response.json({ error: "Player not found." }, { status: 404 });
  const [publicProfile] = await publicPlayers([player]);
  if (player.hasProfile) return Response.json({ player: publicProfile }, { headers: { "Cache-Control": "private, no-store" } });
  if (await privileged(request, player, admin)) return Response.json({ player: backlogToProfile(player) }, { headers: { "Cache-Control": "private, no-store" } });
  if (player.userId) return Response.json({ error: "Player not found." }, { status: 404 });
  return Response.json({ player: { ...publicProfile, contactEmail: "", paymentMethods: undefined } });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug")?.trim() ?? "";
  const pdgaNumber = url.searchParams.get("pdgaNumber")?.replace(/\D/g, "") ?? "";
  const admin = Boolean(await requestAdmin(request));

  if (slug && url.searchParams.get("taken") === "1") {
    const player = await getBacklogBySlug(slug);
    return Response.json({ taken: Boolean(player) });
  }

  if (slug) {
    let player = await getBacklogBySlug(slug);
    const featuredNumber = slug.match(/^pdga-(\d+)$/)?.[1];
    if (!player && featuredNumber) {
      player = await getBacklogPlayer(featuredNumber);
      if (!player) {
        const { findFeaturedPlayer } = await import("@/lib/weeklyFeatured");
        const featured = await findFeaturedPlayer(featuredNumber);
        if (featured) {
          const { player: found, recent } = featured;
          return Response.json({
            player: {
              ...blankProfile(),
              id: `pdga-${found.pdgaNumber}`,
              slug,
              name: found.name,
              hometown: found.hometown,
              photoUrl: isPdgaPhoto(found.photoUrl) ? found.photoUrl : "",
              pdgaNumber: found.pdgaNumber,
              rating: found.rating,
              highestRating: found.rating,
              division: (found.division || "MA1") as Division,
              bio: found.reasons.join(". "),
              pastTournaments: recent.map((result) => ({
                name: result.event,
                date: result.date,
                location: "",
                place: result.place,
                tier: result.tier,
                division: result.division,
              })),
              isUserProfile: false,
              hasProfile: false,
            },
          });
        }
      }
    }
    return playerResponse(request, player, admin);
  }

  if (pdgaNumber) {
    return playerResponse(request, await getBacklogPlayer(pdgaNumber), admin);
  }

  const players = await publicPlayers(await listPublicPlayers());
  return Response.json({ players }, { headers: { "Cache-Control": "private, no-store" } });
}
