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

function mixChannel(start: number, end: number, amount: number) {
  return Math.round(start + (end - start) * amount);
}

function fillFor(state: StateCoverage, maxLoaded: number) {
  const amount = maxLoaded ? Math.max(0, Math.min(1, state.loaded / maxLoaded)) : 0;
  const red = mixChannel(27, 47, amount);
  const green = mixChannel(40, 154, amount);
  const blue = mixChannel(51, 88, amount);
  return `rgb(${red}, ${green}, ${blue})`;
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

function svgPoint(svg: SVGSVGElement, x: number, y: number) {
  const point = svg.createSVGPoint();
  point.x = x;
  point.y = y;
  return point;
}

function isInside(shape: SVGGeometryElement, svg: SVGSVGElement, x: number, y: number) {
  return shape.isPointInFill(svgPoint(svg, x, y));
}

function clearance(shape: SVGGeometryElement, svg: SVGSVGElement, x: number, y: number, step: number) {
  let distance = step;
  while (distance < 90) {
    for (const [dx, dy] of [
      [distance, 0],
      [-distance, 0],
      [0, distance],
      [0, -distance],
      [distance, distance],
      [distance, -distance],
      [-distance, distance],
      [-distance, -distance],
    ]) {
      if (!isInside(shape, svg, x + dx, y + dy)) return distance;
    }
    distance += step;
  }
  return distance;
}

function labelPoint(shape: SVGGraphicsElement, svg: SVGSVGElement) {
  const box = shape.getBBox();
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const geometry = shape as SVGGeometryElement;
  if (typeof geometry.isPointInFill !== "function" || isInside(geometry, svg, center.x, center.y)) {
    return { ...center, box };
  }
  let best = { ...center, score: -1 };
  const steps = 28;
  const step = Math.max(box.width, box.height) / 36;
  for (let column = 0; column < steps; column += 1) {
    for (let row = 0; row < steps; row += 1) {
      const x = box.x + ((column + 0.5) * box.width) / steps;
      const y = box.y + ((row + 0.5) * box.height) / steps;
      if (!isInside(geometry, svg, x, y)) continue;
      const score = clearance(geometry, svg, x, y, step);
      if (score > best.score) best = { x, y, score };
    }
  }
  return { x: best.x, y: best.y, box };
}

function labelState(host: HTMLDivElement, abbr: string, lines: string[], updating: boolean) {
  const shape = host.querySelector(`[data-code="${abbr.toLowerCase()}"]`) as SVGGraphicsElement | null;
  const svg = host.querySelector("svg");
  if (!shape || !svg || !lines.length) return;
  const point = labelPoint(shape, svg);
  const box = point.box;
  const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
  const x = point.x;
  const y = point.y - (lines.length - 1) * 5;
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

function labelStates(host: HTMLDivElement, coverage: StateCoverage[]) {
  host.querySelectorAll(".state-count-label, .state-update-label").forEach((node) => node.remove());
  for (const state of US_STATES) {
    const stats = statsFor(state.abbr, coverage);
    labelState(host, state.abbr, [stats.loaded.toLocaleString()], false);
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
      shape.setAttribute("aria-label", `${stats.name}: ${stats.loaded.toLocaleString()} players`);
      shape.setAttribute("title", `${stats.name}: ${stats.loaded.toLocaleString()} players`);
    shape.style.fill = fillFor(stats, Math.max(0, ...coverage.map((item) => item.loaded)));
    shape.style.stroke = selected === stats.abbr ? "#3dff6e" : "rgba(244, 241, 234, 0.28)";
    shape.style.strokeWidth = selected === stats.abbr ? "2.2" : "0.7";
    shape.style.cursor = "pointer";
  });
}

export default function UsCoverageMap({
  coverage,
  selected,
  onSelect,
  playerCount,
  loading,
  admin = false,
}: {
  coverage: StateCoverage[];
  selected: string;
  onSelect: (abbr: string) => void;
  playerCount: number;
  loading?: boolean;
  admin?: boolean;
}) {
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
    labelStates(node, coverage);
  }, [svg, coverage, selected]);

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
            <DiscLoader message="Loading map…" />
          </div>
        ) : null}
      </div>
      <p className="mt-3 text-sm text-forest-dark">
        {loaded.toLocaleString()} players
      </p>
      {admin ? (
        <p className="mt-3 text-sm">
          <Link href="/admin/socials" className="text-forest hover:text-neon">
            Find popular social golfers
          </Link>
        </p>
      ) : null}
    </div>
  );
}
