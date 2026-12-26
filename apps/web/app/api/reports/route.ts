import { randomUUID } from "node:crypto";
import { getBacklogBySlug, getBacklogPlayer } from "@/lib/playerBacklog";
import { audit, rateLimit, requestIp, writeRecord, type Report } from "@/lib/securityStore";

export async function POST(request: Request) {
  try {
    if (!rateLimit(`report:${requestIp(request)}`, 5, 60 * 60 * 1000)) {
      return Response.json({ error: "Too many reports. Try again later." }, { status: 429 });
    }
    const body = (await request.json()) as { pdgaNumber?: string; slug?: string; reason?: string; contact?: string; dispute?: boolean };
    const number = String(body.pdgaNumber ?? "").replace(/\D/g, "");
    const player = number ? await getBacklogPlayer(number) : body.slug ? await getBacklogBySlug(String(body.slug)) : null;
    if (!player) return Response.json({ error: "Player not found." }, { status: 404 });
    const reason = String(body.reason ?? "").trim();
    const contact = String(body.contact ?? "").trim();
    if (reason.length < 10 || reason.length > 3000) {
      return Response.json({ error: "Describe the problem in 10 to 3,000 characters." }, { status: 400 });
    }
    if (contact && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) || contact.length > 200)) {
      return Response.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (body.dispute && !contact) {
      return Response.json({ error: "Enter your email address so the administrator can contact you about ownership." }, { status: 400 });
    }
    const report: Report = {
      id: randomUUID(),
      pdgaNumber: player.pdgaNumber,
      slug: player.slug,
      reason,
      contact,
      createdAt: new Date().toISOString(),
      status: "open",
      kind: body.dispute ? "dispute" : "report",
    };
    await writeRecord("report", report.id, report);
    await audit("public", body.dispute ? "Ownership dispute reported" : "Impersonation reported", player.pdgaNumber);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Could not send your report. Try again later." }, { status: 500 });
  }
}
