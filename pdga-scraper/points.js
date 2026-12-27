import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { connectPage, waitForPlayerHtml, waitForPort } from "./scrape.js";
import { parseResultDate, parseTextField } from "./parse.js";
import { parseCountry, parseResults, parseSeasonTotals } from "./parsePoints.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let session = null;

export async function closePointsBrowser() {
  const current = session;
  session = null;
  if (!current) return;
  current.client?.socket.close();
  current.chrome.kill("SIGKILL");
  current.xvfb.kill("SIGKILL");
  await sleep(200);
  await rm(current.dir, { recursive: true, force: true }).catch(() => undefined);
}

async function openBrowser(pdgaNumber) {
  if (session) return session;
  const dir = await mkdtemp(join(tmpdir(), "pdga-points-"));
  const port = 9222;
  const xvfb = spawn("Xvfb", [":99", "-screen", "0", "1280x900x24", "-ac"], { stdio: "ignore" });
  await sleep(400);
  const chrome = spawn(
    process.env.CHROME_PATH || "/usr/bin/chromium",
    [
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${dir}`,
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
  session = { dir, xvfb, chrome, client: null, count: 0 };
  try {
    await waitForPort(port);
    session.client = await connectPage(port);
    await waitForPlayerHtml(session.client);
    return session;
  } catch (error) {
    await closePointsBrowser();
    throw error;
  }
}

function validPage(html, pdgaNumber) {
  const title = String(html ?? "").match(/<title>([^<]*)/i)?.[1] ?? "";
  return new RegExp(`#${pdgaNumber}(?:\\D|$)`).test(title);
}

export function parsePlayerPoints(pdgaNumber, currentHtml, year = new Date().getFullYear()) {
  if (!validPage(currentHtml, pdgaNumber)) {
    throw new Error("PDGA did not return the player's tournament points.");
  }
  const season = (html, y) => {
    const parsed = parseSeasonTotals(html);
    return parsed.year === y ? parsed : { year: y, amateurTotal: 0, proTotal: 0, byDivision: [] };
  };
  const seen = new Set();
  const pastTournaments = [];
  for (const [html, y] of [[currentHtml, year]]) {
    if (!html.includes(`${y} Tournament Results`)) continue;
    for (const { name, date, location, place, tier, points, division } of parseResults(html, parseResultDate)) {
      if (!date.startsWith(`${y}-`)) continue;
      const key = `${name}|${date}|${division}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pastTournaments.push({ name, date, location, place, tier, points, division });
    }
  }
  return {
    seasonPoints: season(currentHtml, year),
    pastTournaments,
    classification: parseTextField(currentHtml, "classification"),
    membershipStatus: parseTextField(currentHtml, "membership-status"),
    country: parseCountry(currentHtml),
  };
}

export async function scrapePlayerPoints(pdgaNumber) {
  if (!/^\d+$/.test(pdgaNumber) || pdgaNumber === "0") throw new Error("Enter a PDGA number.");
  if (session && session.count >= 100) await closePointsBrowser();
  const current = await openBrowser(pdgaNumber);
  current.count += 1;
  const year = new Date().getFullYear();
  const urls = [
    `https://www.pdga.com/player/${pdgaNumber}/stats/${year}`,
  ];
  try {
    const pages = await current.client.evaluate(
      `Promise.all(${JSON.stringify(urls)}.map(url => fetch(url, { signal: AbortSignal.timeout(20000) }).then(r => r.ok ? r.text() : "").catch(() => "")))`,
    );
    if (!Array.isArray(pages)) throw new Error("PDGA did not return the player's tournament points.");
    return parsePlayerPoints(pdgaNumber, pages[0], year);
  } catch (error) {
    await closePointsBrowser();
    throw error;
  }
}

export function mergePlayerPoints(data, points) {
  const events = [...(data.pastTournaments ?? [])];
  for (const event of points.pastTournaments) {
    const index = events.findIndex(
      (existing) =>
        existing.name === event.name &&
        existing.date === event.date &&
        (!existing.division || existing.division === event.division),
    );
    if (index >= 0) {
      events[index] = { ...events[index], ...event, location: events[index].location || event.location || "" };
    } else {
      events.push(event);
    }
  }
  events.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  return {
    ...data,
    seasonPoints: points.seasonPoints,
    pastTournaments: events,
    classification: data.classification || points.classification,
    membershipStatus: data.membershipStatus || points.membershipStatus,
    country: data.country || points.country,
  };
}
