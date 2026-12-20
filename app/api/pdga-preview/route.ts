import { previewPdgaPlayer } from "@/lib/pdga";

export async function POST(request: Request) {
  const body = (await request.json()) as { pdgaNumber?: string };
  const pdgaNumber = body.pdgaNumber?.replace(/\D/g, "") ?? "";
  if (pdgaNumber.length < 3) {
    return Response.json({ error: "Enter a PDGA number." }, { status: 400 });
  }

  try {
    const preview = await previewPdgaPlayer(pdgaNumber);
    return Response.json(preview);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not check that PDGA number." },
      { status: 502 },
    );
  }
}
