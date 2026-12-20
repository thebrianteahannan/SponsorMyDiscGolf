import { findSocialCandidates } from "@/lib/socialDiscovery";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    name?: string;
    hometown?: string;
    pdgaNumber?: string;
    aliases?: string[];
  };

  const name = body.name?.trim() ?? "";
  if (!name) {
    return Response.json({ error: "Enter a player name before searching." }, { status: 400 });
  }

  try {
    const result = await findSocialCandidates({
      name,
      hometown: body.hometown?.trim() ?? "",
      pdgaNumber: body.pdgaNumber?.trim() ?? "",
      aliases: Array.isArray(body.aliases) ? body.aliases.map((alias) => String(alias)) : [],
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
