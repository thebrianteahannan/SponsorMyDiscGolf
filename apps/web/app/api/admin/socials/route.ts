import { requestAdmin } from "@/lib/securityAuth";
import { getBacklogPlayer, savePlayerSocials } from "@/lib/playerBacklog";
import { lookupSocialFollowers } from "@/lib/socialLookup";
import { EMPTY_FOLLOWERS, EMPTY_SOCIALS, type SocialFollowers, type SocialLinks } from "@/lib/types";

const FOLLOWER_NETWORKS = ["instagram", "youtube", "tiktok", "facebook"] as const;

function normalizeSocialUrl(network: keyof SocialLinks, url: string) {
  const trimmed = url.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (network !== "website") parsed.pathname = parsed.pathname.toLowerCase();
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return trimmed;
  }
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    adminPdga?: string;
    pdgaNumber?: string;
    socials?: Partial<SocialLinks>;
  };
  if (!(await requestAdmin(request))) {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }
  const pdgaNumber = body.pdgaNumber?.replace(/\D/g, "") ?? "";
  if (!pdgaNumber) {
    return Response.json({ error: "Enter a PDGA number." }, { status: 400 });
  }

  const current = await getBacklogPlayer(pdgaNumber);
  if (!current) {
    return Response.json({ error: "That player is not in the backlog." }, { status: 404 });
  }

  const incoming = { ...EMPTY_SOCIALS, ...(body.socials ?? {}) };
  const socials = Object.fromEntries(
    (Object.keys(EMPTY_SOCIALS) as Array<keyof SocialLinks>).map((network) => [
      network,
      normalizeSocialUrl(network, incoming[network] ?? ""),
    ]),
  ) as SocialLinks;

  const socialFollowers: SocialFollowers = { ...EMPTY_FOLLOWERS };
  await Promise.all(
    FOLLOWER_NETWORKS.map(async (network) => {
      const url = socials[network];
      if (!url) return;
      const lookedUp = await lookupSocialFollowers(network, url);
      const unchanged = (current.socials?.[network] ?? "") === url;
      socialFollowers[network] = lookedUp || (unchanged ? current.socialFollowers?.[network] ?? 0 : 0);
    }),
  );

  const saved = await savePlayerSocials(pdgaNumber, socials, socialFollowers);
  if (!saved) {
    return Response.json({ error: "That player is not in the backlog." }, { status: 404 });
  }
  return Response.json({ ok: true, socials: saved.socials, socialFollowers: saved.socialFollowers });
}
