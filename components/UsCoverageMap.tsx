"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import DiscLoader from "@/components/DiscLoader";
import { US_STATES } from "@/lib/usStates";

export type StateCoverage = {
  abbr: string;
  name: string;
  members: number;
  loaded: number;
  pdgaReady: number;
  socialReady: number;
};

const STATE_CODES = new Set(US_STATES.map((state) => state.abbr.toLowerCase()));

function fillFor(state: StateCoverage) {
  if (!state.loaded) return "#141b27";
  if (!state.pdgaReady) return "#1c3330";
  if (state.pdgaReady === state.loaded && state.socialReady === state.loaded) return "#1f6a45";
  return "#4a3c28";
}

function statsFor(abbr: string, coverage: StateCoverage[]): StateCoverage {
  const found = coverage.find((state) => state.abbr === abbr);
  if (found) return found;
  const meta = US_STATES.find((state) => state.abbr === abbr);
  return {
    abbr,
    name: meta?.name ?? abbr,
    members: meta?.members2025 ?? 0,
    loaded: 0,
    pdgaReady: 0,
    socialReady: 0,
  };
}

function labelState(host: HTMLDivElement, abbr: string, lines: string[], updating: boolean) {
  const shape = host.querySelector(`[data-code="${abbr.toLowerCase()}"]`) as SVGGraphicsElement | null;
  const svg = host.querySelector("svg");
  if (!shape || !svg || !lines.length) return;
  const box = shape.getBBox();
  const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2 - (lines.length - 1) * 5;
  text.classList.add(updating ? "state-update-label" : "state-count-label");
  text.setAttribute("x", String(x));
  text.setAttribute("y", String(y));
  text.setAttribute("text-anchor", "middle");
  text.setAttribute("pointer-events", "none");
  if (box.width < 28) text.setAttribute("font-size", "7");
  lines.forEach((line, index) => {
    const tspan = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
    tspan.setAttribute("x", String(x));
    tspan.setAttribute("dy", index === 0 ? "0" : "1.1em");
    tspan.textContent = line;
    if (updating && index === 0) tspan.setAttribute("fill", "#3dff6e");
    text.appendChild(tspan);
  });
  svg.appendChild(text);
}

function labelStates(
  host: HTMLDivElement,
  coverage: StateCoverage[],
  updating: boolean,
  updateState: string,
  updatePlayer: string,
) {
  host.querySelectorAll(".state-count-label, .state-update-label").forEach((node) => node.remove());
  for (const state of US_STATES) {
    const stats = statsFor(state.abbr, coverage);
    const active = updating && updateState === state.abbr;
    const playerName = updatePlayer.replace(/\s+#\d+\s*$/, "");
    const lines = active
      ? ["Updating", playerName || "player", `${stats.loaded.toLocaleString()} loaded`, percent(stats.loaded, stats.members)]
      : [`${stats.loaded.toLocaleString()}`, percent(stats.loaded, stats.members)];
    labelState(host, state.abbr, lines, active);
  }
}

function paintMap(host: HTMLDivElement, coverage: StateCoverage[], selected: string) {
  host.querySelectorAll("path, circle").forEach((node) => {
    const shape = node as SVGElement;
    const code = (shape.getAttribute("class") || "")
      .toLowerCase()
      .split(/\s+/)
      .find((bit) => STATE_CODES.has(bit) && !bit.includes("-"));
    if (!code) return;
    const stats = statsFor(code.toUpperCase(), coverage);
    shape.dataset.code = code;
    shape.setAttribute("role", "button");
    shape.setAttribute("aria-label", `${stats.name}: ${stats.loaded} of ${stats.members} loaded`);
    shape.setAttribute("title", `${stats.name}: ${stats.loaded} of ${stats.members} loaded`);
    shape.style.fill = fillFor(stats);
    shape.style.stroke = selected === stats.abbr ? "#3dff6e" : "rgba(244, 241, 234, 0.28)";
    shape.style.strokeWidth = selected === stats.abbr ? "2.2" : "0.7";
    shape.style.cursor = "pointer";
  });
}

function percent(part: number, whole: number) {
  if (!whole) return "0%";
  const value = (part / whole) * 100;
  return `${value < 10 ? value.toFixed(1) : Math.round(value)}%`;
}

export default function UsCoverageMap({
  coverage,
  selected,
  onSelect,
  playerCount,
  loading,
  updating,
  updateDone = 0,
  updateTotal = 0,
  updatePlayer = "",
  updateState = "",
  progressMessage = "",
}: {
  coverage: StateCoverage[];
  selected: string;
  onSelect: (abbr: string) => void;
  playerCount: number;
  loading?: boolean;
  updating?: boolean;
  updateDone?: number;
  updateTotal?: number;
  updatePlayer?: string;
  updateState?: string;
  progressMessage?: string;
}) {
  const members = coverage.reduce((sum, state) => sum + state.members, 0);
  const loaded = playerCount || coverage.reduce((sum, state) => sum + state.loaded, 0);
  const host = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/us-map.svg")
      .then((response) => response.text())
      .then(setSvg)
      .catch(() => setError("The map did not load."));
  }, []);

  useEffect(() => {
    const node = host.current;
    if (!node || !svg) return;
    node.innerHTML = svg;
    paintMap(node, coverage, selected);
    labelStates(node, coverage, Boolean(updating), updateState, updatePlayer);
  }, [svg, coverage, selected, updating, updateState, updatePlayer]);

  return (
    <div className="mt-6 rounded-2xl border border-line bg-card p-4">
      {error ? <p className="text-sm text-muted">{error}</p> : null}
      <div className="us-coverage-map-wrap">
        <div
          ref={host}
          className="us-coverage-map"
          onClick={(event) => {
            const node = (event.target as Element).closest("[data-code]");
            const code = node?.getAttribute("data-code");
            if (code) onSelect(code.toUpperCase());
          }}
        />
        {loading || !svg ? (
          <div className="us-coverage-map-loader">
            <DiscLoader message="Loading state coverage…" />
          </div>
        ) : null}
      </div>
      {progressMessage ? <p className="mt-3 text-sm text-neon">{progressMessage}</p> : null}
      <p className="mt-3 text-sm text-forest-dark">
        {loaded.toLocaleString()} players loaded · {percent(loaded, members)} of 2025 members
      </p>
      <p className="mt-2 text-xs text-muted">
        Slate means players are loaded from 2026 results. Bronze means PDGA history is loaded. Green means those players
        also have a social search.
      </p>
      <p className="mt-3 text-sm">
        <Link href="/admin/socials" className="text-forest hover:text-neon">
          Find popular social golfers
        </Link>
      </p>
    </div>
  );
}
