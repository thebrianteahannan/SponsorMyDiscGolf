import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const DEFAULT_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

async function fetchText(url: string, userAgent: string) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": userAgent,
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "en-US,en;q=0.9",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  return await response.text();
}

/** Page HTML from curl, or from fetch when curl is missing or returns nothing. */
export async function curlText(url: string, userAgent?: string) {
  const ua = userAgent || DEFAULT_UA;
  try {
    const { stdout } = await execFileAsync(
      "curl",
      [
        "-sL",
        "--max-time",
        "5",
        "-A",
        ua,
        "-H",
        "Accept: text/html,application/xhtml+xml",
        "-H",
        "Accept-Language: en-US,en;q=0.9",
        "-H",
        "Sec-Fetch-Dest: document",
        "-H",
        "Sec-Fetch-Mode: navigate",
        "-H",
        "Sec-Fetch-Site: none",
        url,
      ],
      { maxBuffer: 3_000_000 },
    );
    if (typeof stdout === "string" && stdout) return stdout;
  } catch {
    // Hosts without curl still need a page fetch.
  }
  try {
    return await fetchText(url, ua);
  } catch {
    return "";
  }
}
