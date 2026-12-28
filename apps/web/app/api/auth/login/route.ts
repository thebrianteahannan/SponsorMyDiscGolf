import { accountUser, activateClaim } from "@/lib/claims";
import { findProfileEmailByPdga } from "@/lib/playerBacklog";
import { rawAuthUser, verifiedFactor, verifyTotp } from "@/lib/securityAuth";
import { rateLimit, readRecord, requestIp, securityLock, type Claim } from "@/lib/securityStore";
import { signInWithPassword } from "@/lib/supabaseAuth";

const unavailable = "Login is temporarily unavailable. Please try again later.";

function isServiceRestricted(error: unknown) {
  return error instanceof Error && /exceed_egress_quota|Service for this project is restricted/i.test(error.message);
}

export async function POST(request: Request) {
  try {
    return await login(request);
  } catch (error) {
    console.error("Login failed:", error);
    return Response.json({ error: unavailable }, { status: 503 });
  }
}

async function login(request: Request) {
  const body = (await request.json()) as { login?: string; password?: string; code?: string };
  const login = body.login?.trim() ?? "";
  const password = body.password ?? "";
  if (!login || !password) {
    return Response.json({ error: "Email or PDGA number and password are required." }, { status: 400 });
  }
  if (
    !rateLimit(`login-ip:${requestIp(request)}`, 30, 15 * 60 * 1000) ||
    !rateLimit(`login:${login.toLowerCase()}`, 10, 15 * 60 * 1000)
  ) {
    return Response.json({ error: "Too many login attempts. Try again in 15 minutes." }, { status: 429 });
  }

  const email = login.includes("@")
    ? login.toLowerCase()
    : (await findProfileEmailByPdga(login.replace(/\D/g, ""))) ?? "";
  if (!email) {
    return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
  }

  try {
    let session = await signInWithPassword(email, password);
    if (!session.user || !session.access_token) {
      return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    const claim = await readRecord<Claim>("claim", session.user.id);
    if (claim?.status === "removed") {
      return Response.json({ error: "This account no longer has access to the player profile." }, { status: 403 });
    }
    const auth = await rawAuthUser(session.access_token);
    if (claim && (claim.status === "pending" || claim.status === "rejected")) {
      await securityLock(async () => {
        const latest = await readRecord<Claim>("claim", claim.userId);
        if (latest) await activateClaim(latest);
      });
    }
    const factor = verifiedFactor(auth);
    if (factor) {
      if (!body.code?.trim()) {
        return Response.json({ mfaRequired: true }, { status: 401 });
      }
      try {
        const verified = await verifyTotp(session.access_token, factor.id, body.code.trim());
        session = { ...verified, user: session.user };
      } catch {
        return Response.json({ error: "The authenticator code is incorrect.", mfaRequired: true }, { status: 401 });
      }
    }
    const user = await accountUser(session.user!.id, session.user!.email);
    if (!user) {
      return Response.json({ error: "No profile is saved for that account." }, { status: 404 });
    }
    return Response.json({ user, session });
  } catch (error) {
    if (isServiceRestricted(error)) {
      return Response.json({ error: unavailable }, { status: 503 });
    }
    if (error instanceof Error && /email not confirmed/i.test(error.message)) {
      return Response.json({ error: "Confirm your email before logging in.", confirmationRequired: true, email }, { status: 403 });
    }
    return Response.json({ error: "Email or password is incorrect." }, { status: 401 });
  }
}
