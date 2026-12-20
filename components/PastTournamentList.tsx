"use client";

import { useState } from "react";
import { formatDate } from "@/lib/format";
import type { PastTournament } from "@/lib/types";

export default function PastTournamentList({
  events,
  emptyLabel,
}: {
  events: PastTournament[];
  emptyLabel: string;
}) {
  const [open, setOpen] = useState(false);

  if (!events.length) {
    return <p className="mt-3 text-sm text-muted">{emptyLabel}</p>;
  }

  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm text-muted">
        {events.length} past tournament{events.length === 1 ? "" : "s"}
      </p>
      <button
        type="button"
        className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? "Hide past tournaments" : "Show past tournaments"}
      </button>
      {open ? (
        <ul className="max-h-80 space-y-3 overflow-y-auto">
          {events.map((event, index) => (
            <li key={`${event.name}-${event.date}-${index}`} className="rounded-xl bg-inset px-4 py-3">
              <p className="font-semibold">{event.name}</p>
              <p className="text-sm text-muted">
                {formatDate(event.date)}
                {event.location ? ` · ${event.location}` : ""}
                {event.place ? ` · Place ${event.place}` : ""}
                {event.tier ? ` · ${event.tier}` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
