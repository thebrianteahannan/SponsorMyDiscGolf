import { getPdgaJob, startPdgaJob } from "@/lib/pdga";

export async function POST(request: Request) {
  const body = (await request.json()) as { pdgaNumber?: string };
  const pdgaNumber = body.pdgaNumber?.trim() ?? "";
  if (!pdgaNumber.replace(/\D/g, "")) {
    return Response.json({ error: "Enter a PDGA number." }, { status: 400 });
  }

  try {
    const job = await startPdgaJob(pdgaNumber);
    return Response.json(job, { status: 202 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not start the PDGA scrape." },
      { status: 502 },
    );
  }
}

export async function GET(request: Request) {
  const jobId = new URL(request.url).searchParams.get("jobId")?.trim() ?? "";
  if (!jobId) {
    return Response.json({ error: "Missing PDGA scrape job id." }, { status: 400 });
  }

  try {
    const job = await getPdgaJob(jobId);
    return Response.json(job);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not check the PDGA scrape." },
      { status: 502 },
    );
  }
}
