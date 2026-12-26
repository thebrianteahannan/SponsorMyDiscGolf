"use client";

import { useState } from "react";
import { formatDate } from "@/lib/format";
import type { RatingHistoryEntry } from "@/lib/types";

export default function RatingHistoryList({
  entries,
  emptyLabel,
}: {
  entries: RatingHistoryEntry[];
  emptyLabel: string;
}) {
  const [open, setOpen] = useState(false);

  if (!entries.length) {
    return <p className="mt-3 text-sm text-muted">{emptyLabel}</p>;
  }

  return (
    <div className="mt-4 space-y-4">
      <RatingHistoryChart entries={entries} />
      <button
        type="button"
        className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? "Hide rating details" : "Show rating details"}
      </button>
      {open ? (
        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {entries.map((entry, index) => (
            <li
              key={`${entry.date}-${entry.rating}-${index}`}
              className="flex items-center justify-between rounded-xl bg-inset px-4 py-3"
            >
              <p className="text-sm text-muted">{formatDate(entry.date)}</p>
              <p className="font-sport text-xl font-bold text-neon">{entry.rating}</p>
              <p className="text-sm text-muted">
                {entry.roundsUsed ? `${entry.roundsUsed} rounds` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function RatingHistoryChart({ entries }: { entries: RatingHistoryEntry[] }) {
  const points = [...entries]
    .filter((entry) => entry.date && entry.rating)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!points.length) return null;

  const width = 640;
  const height = 220;
  const pad = { top: 20, right: 18, bottom: 44, left: 56 };
  const ratings = points.map((point) => point.rating);
  const minRating = Math.min(...ratings);
  const maxRating = Math.max(...ratings);
  const span = Math.max(maxRating - minRating, 10);
  const yMin = minRating - Math.round(span * 0.15);
  const yMax = maxRating + Math.round(span * 0.15);
  const innerWidth = width - pad.left - pad.right;
  const innerHeight = height - pad.top - pad.bottom;
  const xFor = (index: number) =>
    pad.left + (points.length === 1 ? innerWidth / 2 : (index / (points.length - 1)) * innerWidth);
  const yFor = (rating: number) => pad.top + ((yMax - rating) / (yMax - yMin)) * innerHeight;
  const line = points.map((point, index) => `${xFor(index)},${yFor(point.rating)}`).join(" ");
  const ticks = [yMax, Math.round((yMin + yMax) / 2), yMin];
  const labelIndexes = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];

  return (
    <div className="rounded-xl bg-inset px-3 py-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-52 w-full"
        role="img"
        aria-label="Ratings history chart"
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={yFor(tick)}
              y2={yFor(tick)}
              stroke="rgba(215, 222, 234, 0.18)"
            />
            <text x={pad.left - 8} y={yFor(tick) + 5} textAnchor="end" fill="#a7b0c0" fontSize="16">
              {tick}
            </text>
          </g>
        ))}
        <polyline fill="none" stroke="#3dff6e" strokeWidth="3" points={line} />
        {points.map((point, index) => (
          <circle key={`${point.date}-${index}`} cx={xFor(index)} cy={yFor(point.rating)} r="3.5" fill="#3dff6e">
            <title>
              {formatDate(point.date)}: {point.rating}
            </title>
          </circle>
        ))}
        {labelIndexes.map((index) => (
          <text
            key={`label-${index}`}
            x={xFor(index)}
            y={height - 12}
            textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}
            fill="#a7b0c0"
            fontSize="15"
          >
            {formatDate(points[index].date)}
          </text>
        ))}
      </svg>
    </div>
  );
}
