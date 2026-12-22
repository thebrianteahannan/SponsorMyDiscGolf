"use client";

import { useEffect, useRef, useState } from "react";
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
  if (!state.loaded) return "#10151f";
  if (!state.pdgaReady) return "#3d4a3a";
  if (state.pdgaReady === state.loaded && state.socialReady === state.loaded) return "#3dff6e";
  return "#c6a36a";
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
    shape.style.stroke = selected === stats.abbr ? "#3dff6e" : "#d7deea";
    shape.style.strokeWidth = selected === stats.abbr ? "2.4" : "0.8";
    shape.style.cursor = "pointer";
  });
}

export default function UsCoverageMap({
  coverage,
  selected,
  onSelect,
}: {
  coverage: StateCoverage[];
  selected: string;
  onSelect: (abbr: string) => void;
}) {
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
  }, [svg, coverage, selected]);

  return (
    <div className="mt-6 rounded-2xl border border-line bg-card p-4">
      {error ? <p className="text-sm text-muted">{error}</p> : null}
      <div
        ref={host}
        className="us-coverage-map"
        onClick={(event) => {
          const node = (event.target as Element).closest("[data-code]");
          const code = node?.getAttribute("data-code");
          if (code) onSelect(code.toUpperCase());
        }}
      />
      <p className="mt-3 text-xs text-muted">
        Dark green means players are loaded from 2026 results. Gold means PDGA history is loaded. Bright green means those
        players also have a social search.
      </p>
    </div>
  );
}
