import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parsePdgaPlayer } from "./parse.js";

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
      this.pending.set(id, { resolve, reject });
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
  throw new Error("Chromium did not start in time to scrape PDGA.");
}

async function connectPage(port) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const response = await fetch(`http://127.0.0.1:${port}/json`);
    const targets = await response.json();
    const page = targets.find((target) => target.type === "page" && target.webSocketDebuggerUrl);
    if (page?.webSocketDebuggerUrl) {
      const socket = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((resolve, reject) => {
        socket.addEventListener("open", () => resolve());
        socket.addEventListener("error", () => reject(new Error("Could not connect to Chromium.")));
      });
      return new CdpClient(socket);
    }
    await sleep(150);
  }
  throw new Error("Chromium opened without a page to scrape PDGA.");
}

function findChallengeIframe(node) {
  if (!node) return null;
  if (node.nodeName === "IFRAME") return node.nodeId;
  for (const child of node.children || []) {
    const found = findChallengeIframe(child);
    if (found) return found;
  }
  for (const shadow of node.shadowRoots || []) {
    const found = findChallengeIframe(shadow);
    if (found) return found;
  }
  if (node.contentDocument) return findChallengeIframe(node.contentDocument);
  return null;
}

async function clickCloudflareCheckbox(client) {
  await client.send("DOM.enable");
  const documentNode = await client.send("DOM.getDocument", { depth: -1, pierce: true });
  const iframeId = findChallengeIframe(documentNode.root);
  if (!iframeId) return false;

  const box = await client.send("DOM.getBoxModel", { nodeId: iframeId });
  const content = box.model?.content;
  if (!content) return false;

  const x = content[0] + 28;
  const y = (content[1] + content[5]) / 2;
  await client.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await sleep(150);
  await client.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x,
    y,
    button: "left",
    clickCount: 1,
  });
  await client.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x,
    y,
    button: "left",
    clickCount: 1,
  });
  return true;
}

async function waitForPlayerHtml(client, onProgress) {
  let lastClickAt = 0;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const html = await client.evaluate("document.documentElement.outerHTML");
    const title = await client.evaluate("document.title");
    if (html?.includes("Current Rating") || html?.includes("player-info")) return html;
    if (title?.includes("Page not found") || html?.includes("The requested page could not be found")) {
      throw new Error("No PDGA player found for that number.");
    }
    const challenged = title?.includes("Just a moment") || html?.includes("Verify you are human");
    if (challenged && Date.now() - lastClickAt > 2500) {
      onProgress?.("Opening the PDGA player page…");
      try {
        const clicked = await clickCloudflareCheckbox(client);
        if (clicked) lastClickAt = Date.now();
      } catch {
        // The challenge widget is not ready to click yet.
      }
    }
    await sleep(500);
  }
  throw new Error("PDGA did not return player data in time.");
}

async function fetchPdgaPages(urls, onProgress) {
  const userDataDir = await mkdtemp(join(tmpdir(), "pdga-scrape-"));
  const port = 9222;
  const xvfb = spawn("Xvfb", [":99", "-screen", "0", "1280x900x24", "-ac"], { stdio: "ignore" });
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
    { stdio: "ignore", env: { ...process.env, DISPLAY: process.env.DISPLAY || ":99" } },
  );

  try {
    await waitForPort(port);
    const client = await connectPage(port);
    const pages = [];
    for (const [index, url] of urls.entries()) {
      if (index > 0) await client.send("Page.navigate", { url });
      pages.push(await waitForPlayerHtml(client, onProgress));
    }
    return pages;
  } finally {
    chrome.kill("SIGKILL");
    xvfb.kill("SIGKILL");
    await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function fetchCareerPages(pdgaNumber, onProgress) {
  const year = new Date().getFullYear();
  const userDataDir = await mkdtemp(join(tmpdir(), "pdga-scrape-"));
  const port = 9222;
  const xvfb = spawn("Xvfb", [":99", "-screen", "0", "1280x900x24", "-ac"], { stdio: "ignore" });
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
      `https://www.pdga.com/player/${pdgaNumber}`,
    ],
    { stdio: "ignore", env: { ...process.env, DISPLAY: process.env.DISPLAY || ":99" } },
  );

  try {
    await waitForPort(port);
    const client = await connectPage(port);
    const currentHtml = await waitForPlayerHtml(client, onProgress);
    const memberSince = Number(currentHtml.match(/Member Since:[\s\S]{0,80}?(\d{4})/i)?.[1] ?? 0);
    const startYear = memberSince || year - 1;
    const extraHtml = [];
    let careerComplete = true;

    onProgress?.("Reading career tournament history…");
    for (let statsYear = startYear; statsYear < year; statsYear += 1) {
      const html = await client.evaluate(
        `fetch(${JSON.stringify(`https://www.pdga.com/player/${pdgaNumber}/stats/${statsYear}`)}).then((response) => response.text())`,
      );
      if (html?.includes("Tournament Results") || html?.includes("player-info")) extraHtml.push(html);
      else careerComplete = false;
    }

    const historyHtml = await client.evaluate(
      `fetch(${JSON.stringify(`https://www.pdga.com/player/${pdgaNumber}/history`)}).then((response) => response.text())`,
    );
    let detailsHtml = "";
    try {
      detailsHtml = (await client.evaluate(
        `fetch(${JSON.stringify(`https://www.pdga.com/player/${pdgaNumber}/details`)}, { signal: AbortSignal.timeout(20000) }).then((response) => response.ok ? response.text() : "").catch(() => "")`,
      )) ?? "";
    } catch {
      // Keep the rest of the profile available if round details cannot be read.
    }
    return { currentHtml, previousHtml: extraHtml.at(-1) ?? "", historyHtml: historyHtml ?? "", extraHtml, detailsHtml, careerComplete };
  } finally {
    chrome.kill("SIGKILL");
    xvfb.kill("SIGKILL");
    await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

function previewName(html) {
  const title = html.match(/<title>([^<]+)/i)?.[1] ?? "";
  return title
    .replace(/\s+\|\s+Professional Disc Golf Association\s*$/i, "")
    .replace(/\s+#\d+\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function waitForDirectoryHtml(client, onProgress, stateName = "") {
  let lastClickAt = 0;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const html = await client.evaluate("document.documentElement.outerHTML");
    const title = await client.evaluate("document.title");
    const rowsReady = stateName
      ? html?.includes(`<td>${stateName}</td>`) || html?.includes(`>${stateName}</td>`)
      : html?.includes("/player/");
    if (title?.includes("PDGA Player Search") && rowsReady && /Displaying\s+\d+/.test(html ?? "")) return html;
    const challenged = title?.includes("Just a moment") || html?.includes("Verify you are human");
    if (challenged && Date.now() - lastClickAt > 2500) {
      onProgress?.("Opening the PDGA player directory…");
      try {
        const clicked = await clickCloudflareCheckbox(client);
        if (clicked) lastClickAt = Date.now();
      } catch {
        // The challenge widget is not ready to click yet.
      }
    }
    await sleep(500);
  }
  const html = (await client.evaluate("document.documentElement.outerHTML")) ?? "";
  const title = (await client.evaluate("document.title")) ?? "";
  await writeFile("/tmp/pdga-dir-fail.html", html).catch(() => undefined);
  throw new Error(`PDGA did not return the player directory in time. ${title}`);
}

export async function fetchDirectoryPage(url, onProgress, stateName = "") {
  const userDataDir = await mkdtemp(join(tmpdir(), "pdga-directory-"));
  const port = 9222;
  const xvfb = spawn("Xvfb", [":99", "-screen", "0", "1280x900x24", "-ac"], { stdio: "ignore" });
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
      url,
    ],
    { stdio: "ignore", env: { ...process.env, DISPLAY: process.env.DISPLAY || ":99" } },
  );

  try {
    await waitForPort(port);
    const client = await connectPage(port);
    await sleep(1500);
    const fetched = await client.evaluate(
      `fetch(${JSON.stringify(url)}).then((response) => response.text())`,
    );
    if (typeof fetched === "string") {
      await writeFile("/tmp/pdga-fetched.html", fetched).catch(() => undefined);
      if (!stateName || fetched.includes(`>${stateName}</td>`)) return fetched;
    }
    return await waitForDirectoryHtml(client, onProgress, stateName);
  } finally {
    chrome.kill("SIGKILL");
    xvfb.kill("SIGKILL");
    await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function previewPdgaPlayer(pdgaNumber) {
  try {
    const [html] = await fetchPdgaPages([`https://www.pdga.com/player/${pdgaNumber}`]);
    const name = previewName(html ?? "");
    return {
      pdgaNumber,
      found: Boolean(name) && (html ?? "").includes(`#${pdgaNumber}`),
      name,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes("No PDGA player")) {
      return { pdgaNumber, found: false, name: "" };
    }
    throw error;
  }
}

export async function scrapePdgaPlayer(pdgaNumber, onProgress) {
  onProgress?.("Opening the PDGA player page…");
  const { currentHtml, previousHtml, historyHtml, extraHtml, detailsHtml, careerComplete } = await fetchCareerPages(pdgaNumber, onProgress);
  onProgress?.("Reading rating, ratings history, and tournament history…");
  return parsePdgaPlayer(pdgaNumber, currentHtml, previousHtml, historyHtml, extraHtml, careerComplete ? detailsHtml : undefined);
}

export { waitForPort, connectPage, waitForPlayerHtml };
