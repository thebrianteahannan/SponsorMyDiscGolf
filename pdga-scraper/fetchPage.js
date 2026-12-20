import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class CdpClient {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 0;
    this.pending = new Map();
    this.socket.addEventListener("message", (event) => {
      const payload = JSON.parse(String(event.data));
      if (!payload.id) return;
      const waiter = this.pending.get(payload.id);
      if (!waiter) return;
      this.pending.delete(payload.id);
      if (payload.error) waiter.reject(new Error(payload.error.message ?? "Chrome request failed."));
      else waiter.resolve(payload.result);
    });
  }

  send(method, params = {}) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("Chromium request timed out."));
      }, 12000);
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    return result.result?.value;
  }
}

async function waitForPort(port) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return;
    } catch {
      // Chromium has not opened the debugger port yet.
    }
    await sleep(150);
  }
  throw new Error("Chromium did not start in time to fetch that page.");
}

async function connectPage(port) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const response = await fetch(`http://127.0.0.1:${port}/json`);
    const targets = await response.json();
    const page = targets.find((target) => target.type === "page" && target.webSocketDebuggerUrl);
    if (page?.webSocketDebuggerUrl) {
      const socket = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Could not connect to Chromium.")), 5000);
        socket.addEventListener("open", () => {
          clearTimeout(timer);
          resolve();
        });
        socket.addEventListener("error", () => {
          clearTimeout(timer);
          reject(new Error("Could not connect to Chromium."));
        });
      });
      return new CdpClient(socket);
    }
    await sleep(150);
  }
  throw new Error("Chromium opened without a page to fetch.");
}

async function waitForHtml(client) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const html = await client.evaluate("document.documentElement.outerHTML");
    const title = await client.evaluate("document.title");
    const challenged = title?.includes("Just a moment") || html?.includes("Verify you are human");
    if (html && html.length > 800 && !challenged) return html;
    await sleep(250);
  }
  return (await client.evaluate("document.documentElement.outerHTML")) ?? "";
}

export async function fetchPages(urls) {
  const userDataDir = await mkdtemp(join(tmpdir(), "social-fetch-"));
  const port = 9300 + Math.floor(Math.random() * 200);
  const display = `:${90 + Math.floor(Math.random() * 8)}`;
  const xvfb = spawn("Xvfb", [display, "-screen", "0", "1280x900x24", "-ac"], { stdio: "ignore" });
  await sleep(400);

  const chrome = spawn(
    process.env.CHROME_PATH || "/usr/bin/chromium",
    [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-blink-features=AutomationControlled",
      "--no-first-run",
      "--no-default-browser-check",
      "--window-size=1200,900",
      urls[0],
    ],
    { stdio: "ignore", env: { ...process.env, DISPLAY: display } },
  );

  try {
    await waitForPort(port);
    const client = await connectPage(port);
    const pages = [];
    for (const [index, url] of urls.entries()) {
      if (index > 0) await client.send("Page.navigate", { url });
      pages.push({ url, html: await waitForHtml(client) });
    }
    return pages;
  } finally {
    chrome.kill("SIGKILL");
    xvfb.kill("SIGKILL");
    await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
