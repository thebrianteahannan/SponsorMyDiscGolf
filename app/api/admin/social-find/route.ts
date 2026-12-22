import { isAdminPdga } from "@/lib/admin";
import { enqueueScraperJob } from "@/lib/scraperJobs";
import { queuedSocialFindJob, readSocialFindCatalog, writeSocialFindCatalog } from "@/lib/socialFindStore";

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (!isAdminPdga(url.searchParams.get("adminPdga"))) {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }
  try {
    const [catalog, job] = await Promise.all([readSocialFindCatalog(), queuedSocialFindJob()]);
    return Response.json({
      ...catalog,
      running: catalog.running || Boolean(job),
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not load social finds." },
      { status: 502 },
    );
  }
}

export async function POST(request: Request) {
  const body = (await request.json()) as { adminPdga?: string };
  if (!isAdminPdga(body.adminPdga)) {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }
  try {
    const existing = await queuedSocialFindJob();
    if (existing) {
      const catalog = await readSocialFindCatalog();
      return Response.json({ ...catalog, running: true, message: catalog.message || "Social discovery is already running." });
    }
    const catalog = await readSocialFindCatalog();
    await writeSocialFindCatalog({
      ...catalog,
      running: true,
      message: "Waiting for the social worker…",
      updatedAt: new Date().toISOString(),
    });
    await enqueueScraperJob("social-discover", {});
    return Response.json({ ...(await readSocialFindCatalog()), running: true }, { status: 202 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not start social discovery." },
      { status: 502 },
    );
  }
}
