import net from "node:net";
import tls from "node:tls";
import type { Claim } from "@/lib/securityStore";

export function emailConfigured() {
  return Boolean(
    process.env.SECURITY_EMAIL_FROM &&
      (process.env.RESEND_API_KEY || process.env.SMTP_HOST),
  );
}

function clean(value: string) {
  return value.replace(/[\r\n]/g, " ");
}

async function sendSmtp(to: string, subject: string, text: string) {
  const host = process.env.SMTP_HOST!;
  const port = Number(process.env.SMTP_PORT || 587);
  const from = process.env.SECURITY_EMAIL_FROM!;
  const address = (value: string) => value.match(/<([^>]+)>/)?.[1] ?? value;
  let socket: net.Socket = port === 465 ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
  let buffer = "";
  let lines: string[] = [];
  const queue: string[] = [];
  let waiter: { resolve: (value: string) => void; reject: (error: Error) => void } | null = null;
  let failure: Error | null = null;

  function fail(error: Error) {
    failure = error;
    waiter?.reject(error);
    waiter = null;
  }
  function attach(s: net.Socket) {
    s.setTimeout(15000, () => s.destroy(new Error("Email server timed out.")));
    s.on("error", fail);
    s.on("data", onData);
  }
  function onData(chunk: Buffer) {
    buffer += chunk.toString("utf8");
    let index: number;
    while ((index = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, index).replace(/\r$/, "");
      buffer = buffer.slice(index + 1);
      lines.push(line);
      if (/^\d{3}(?: |$)/.test(line)) {
        const response = lines.join("\n");
        lines = [];
        if (waiter) {
          const w = waiter;
          waiter = null;
          w.resolve(response);
        } else queue.push(response);
      }
    }
  }
  async function read(expected: string) {
    if (failure) throw failure;
    const response = queue.length
      ? queue.shift()!
      : await new Promise<string>((resolve, reject) => {
          waiter = { resolve, reject };
        });
    if (!expected.split(",").some((code) => response.startsWith(code))) {
      throw new Error(`Email server rejected the request (${response.slice(0, 3)}).`);
    }
    return response;
  }
  async function command(value: string, expected = "250") {
    socket.write(`${value}\r\n`);
    return read(expected);
  }

  try {
    attach(socket);
    await read("220");
    await command("EHLO sponsormydiscgolf");
    if (port !== 465) {
      await command("STARTTLS", "220");
      socket.removeListener("data", onData);
      socket.removeListener("error", fail);
      const plain = socket;
      socket = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const secure = tls.connect({ socket: plain, servername: host }, () => resolve(secure));
        secure.once("error", reject);
      });
      attach(socket);
      await command("EHLO sponsormydiscgolf");
    }
    if (process.env.SMTP_USER) {
      await command("AUTH LOGIN", "334");
      await command(Buffer.from(process.env.SMTP_USER).toString("base64"), "334");
      await command(Buffer.from(process.env.SMTP_PASSWORD || "").toString("base64"), "235");
    }
    await command(`MAIL FROM:<${clean(address(from))}>`);
    await command(`RCPT TO:<${clean(address(to))}>`);
    await command("DATA", "354");
    const body = Buffer.from(text, "utf8").toString("base64").match(/.{1,76}/g)?.join("\r\n") ?? "";
    await command(
      [
        `From: ${clean(from)}`,
        `To: ${clean(to)}`,
        `Subject: =?UTF-8?B?${Buffer.from(clean(subject)).toString("base64")}?=`,
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
        "",
        body,
        ".",
      ].join("\r\n"),
    );
    socket.write("QUIT\r\n");
  } finally {
    socket.destroy();
  }
}

export async function sendSecurityEmail(to: string, subject: string, text: string) {
  if (!emailConfigured() || !to) return false;
  try {
    if (process.env.RESEND_API_KEY) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from: process.env.SECURITY_EMAIL_FROM, to: [to], subject, text }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`Email provider returned ${response.status}.`);
    } else {
      await sendSmtp(to, subject, text);
    }
    return true;
  } catch (error) {
    console.error("Could not send security email:", error instanceof Error ? error.message : "Unknown error");
    return false;
  }
}

export function siteUrl(request?: Request) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  if (request) {
    const url = new URL(request.url);
    const host = request.headers.get("host");
    if (host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return `${url.protocol}//${host}`;
    return url.origin;
  }
  return "http://localhost:3001";
}

export async function notify(claim: Claim, message: string, extra = "") {
  claim.notices = [{ at: new Date().toISOString(), message }, ...(claim.notices ?? [])].slice(0, 30);
  const recipients = new Set([claim.email]);
  if (claim.junior && claim.guardian?.email) recipients.add(claim.guardian.email);
  let sent = false;
  for (const recipient of recipients) {
    const result = await sendSecurityEmail(recipient, "Sponsor My Disc Golf account security", `${message}${extra ? `\n\n${extra}` : ""}`);
    sent = sent || result;
  }
  return sent;
}
