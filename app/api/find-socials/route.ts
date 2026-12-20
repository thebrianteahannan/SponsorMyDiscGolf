import { findSocialAlternative, findSocialLinks } from "@/lib/findSocials";
import { EMPTY_SOCIALS, type SocialLinks } from "@/lib/types";

function isSocialNetwork(value: string): value is keyof SocialLinks {
  return value in EMPTY_SOCIALS;
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    name?: string;
    hometown?: string;
    keywords?: string;
    pdgaNumber?: string;
    network?: string;
    exclude?: string[];
  };

  const name = body.name?.trim() ?? "";
  const keywords = body.keywords?.trim() ?? "";
  if (!name && !keywords) {
    return Response.json(
      { error: "Enter your name or a nickname before searching." },
      { status: 400 },
    );
  }

  try {
    if (body.network) {
      if (!isSocialNetwork(body.network)) {
        return Response.json({ error: "Unknown social network." }, { status: 400 });
      }
      const result = await findSocialAlternative({
        name,
        hometown: body.hometown?.trim() ?? "",
        keywords,
        pdgaNumber: body.pdgaNumber?.trim() ?? "",
        network: body.network,
        exclude: Array.isArray(body.exclude) ? body.exclude : [],
      });
      return Response.json(result);
    }

    const result = await findSocialLinks({
      name,
      hometown: body.hometown?.trim() ?? "",
      keywords,
      pdgaNumber: body.pdgaNumber?.trim() ?? "",
    });
    return Response.json(result);
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not search for social profiles right now.",
      },
      { status: 502 },
    );
  }
}
