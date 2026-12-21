import { isAdminPdga } from "@/lib/admin";
import { savePlayerSocials } from "@/lib/playerBacklog";
import { EMPTY_SOCIALS, type SocialLinks } from "@/lib/types";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    adminPdga?: string;
    pdgaNumber?: string;
    socials?: Partial<SocialLinks>;
  };
  if (!isAdminPdga(body.adminPdga)) {
    return Response.json({ error: "Admin access required." }, { status: 403 });
  }
  const pdgaNumber = body.pdgaNumber?.replace(/\D/g, "") ?? "";
  if (!pdgaNumber) {
    return Response.json({ error: "Enter a PDGA number." }, { status: 400 });
  }

  const saved = await savePlayerSocials(pdgaNumber, { ...EMPTY_SOCIALS, ...(body.socials ?? {}) });
  if (!saved) {
    return Response.json({ error: "That player is not in the backlog." }, { status: 404 });
  }
  return Response.json({ ok: true });
}
