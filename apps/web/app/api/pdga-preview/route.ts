import { previewPdgaPlayer } from "@/lib/pdga";
import { getBacklogPlayer, saveBacklogPlayer } from "@/lib/playerBacklog";

export async function POST(request: Request) {
  const body = (await request.json()) as { pdgaNumber?: string };
  const pdgaNumber = body.pdgaNumber?.replace(/\D/g, "") ?? "";
  if (pdgaNumber.length < 3) {
    return Response.json({ error: "Enter a PDGA number." }, { status: 400 });
  }

  try {
    const cached = await getBacklogPlayer(pdgaNumber);
    if (cached?.name) {
      return Response.json({ pdgaNumber, found: true, name: cached.name, cached: true });
    }

    const preview = await previewPdgaPlayer(pdgaNumber);
    if (preview.found && preview.name) {
      await saveBacklogPlayer(pdgaNumber, { name: preview.name }, false);
    }
    return Response.json(preview);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not check that PDGA number." },
      { status: 502 },
    );
  }
}
