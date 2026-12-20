import { findSocialCandidates, type SocialSearchProgress } from "@/lib/socialDiscovery";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    name?: string;
    hometown?: string;
    pdgaNumber?: string;
    aliases?: string[];
    needEmail?: boolean;
    networks?: Array<"facebook" | "instagram" | "youtube" | "tiktok">;
  };

  const name = body.name?.trim() ?? "";
  if (!name) {
    return Response.json({ error: "Enter a player name before searching." }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      try {
        const result = await findSocialCandidates(
          {
            name,
            hometown: body.hometown?.trim() ?? "",
            pdgaNumber: body.pdgaNumber?.trim() ?? "",
            aliases: Array.isArray(body.aliases) ? body.aliases.map((alias) => String(alias)) : [],
            needEmail: body.needEmail !== false,
            networks: Array.isArray(body.networks)
              ? body.networks.filter((network) =>
                  network === "facebook" || network === "instagram" || network === "youtube" || network === "tiktok",
                )
              : undefined,
          },
          (progress: SocialSearchProgress) => send({ type: "progress", ...progress }),
        );
        send({ type: "done", ...result });
      } catch (error) {
        send({
          type: "error",
          error: error instanceof Error ? error.message : "Could not search for social profiles right now.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-cache",
    },
  });
}
