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

function pageStillLoading(html, title) {
  const heading = `${title ?? ""}`.trim();
  if (!html || html.length < 800) return true;
  if (!heading && html.length < 20000) return true;
  if (heading.includes("Just a moment") || html.includes("Verify you are human")) return true;
  if (/^(log in|login|log into facebook|facebook|instagram|youtube)\b/i.test(heading)) return true;
  return false;
}

async function waitForHtml(client, url = "") {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const html = await client.evaluate("document.documentElement.outerHTML");
    const title = `${(await client.evaluate("document.title")) ?? ""}`.trim();
    if (!pageStillLoading(html, title)) return html;
    const facebookWall = /facebook\.com/i.test(url) && /^(facebook|log in|login|log into facebook)\b/i.test(title);
    if (attempt >= 8 && (facebookWall || /^(log in|login|log into facebook)\b/i.test(title))) {
      return html ?? "";
    }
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
      "about:blank",
    ],
    { stdio: "ignore", env: { ...process.env, DISPLAY: display } },
  );

  try {
    await waitForPort(port);
    const client = await connectPage(port);
    await client.send("Network.enable");
    const pages = [];
    for (const url of urls) {
      const facebook = /facebook\.com/i.test(url);
      await client.send("Network.setUserAgentOverride", {
        userAgent: facebook
          ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
          : "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      });
      const target = /instagram\.com\/[^/]+\/?$/i.test(url) ? `${url.replace(/\/$/, "")}/embed/` : url;
      await client.send("Page.navigate", { url: target });
      pages.push({ url, html: await waitForHtml(client, url) });
    }
    return pages;
  } finally {
    chrome.kill("SIGKILL");
    xvfb.kill("SIGKILL");
    await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
