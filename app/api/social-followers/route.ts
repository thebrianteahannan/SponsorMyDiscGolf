import { lookupSocialFollowers, lookupSocialPhoto } from "@/lib/socialLookup";
import { EMPTY_SOCIALS, type SocialLinks } from "@/lib/types";

function isSocialNetwork(value: string): value is keyof SocialLinks {
  return value in EMPTY_SOCIALS;
}

export async function POST(request: Request) {
  const body = (await request.json()) as { network?: string; url?: string };
  const network = body.network?.trim() ?? "";
  const url = body.url?.trim() ?? "";

  if (!isSocialNetwork(network) || network === "website") {
    return Response.json({ error: "Choose a social network." }, { status: 400 });
  }
  if (!url) {
    return Response.json({ followers: 0 });
  }

  try {
    const [followers, photoUrl] = await Promise.all([
      lookupSocialFollowers(network, url),
      lookupSocialPhoto(network, url),
    ]);
    return Response.json({ followers, photoUrl });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error ? error.message : "Could not look up followers right now.",
      },
      { status: 502 },
    );
  }
}
