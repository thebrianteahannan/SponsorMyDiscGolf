import { findSocialLinks } from "@/lib/findSocials";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    name?: string;
    hometown?: string;
    keywords?: string;
    pdgaNumber?: string;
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
