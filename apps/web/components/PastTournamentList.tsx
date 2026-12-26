"use client";

import LocationRegion from "@/components/LocationRegion";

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

  const year = new Date().getFullYear();
  const thisYearEvents = events.filter((event) => event.date.startsWith(`${year}-`));

  if (!thisYearEvents.length) {
    return <p className="mt-3 text-sm text-muted">{emptyLabel}</p>;
  }

  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm text-muted">
        {thisYearEvents.length} completed tournament{thisYearEvents.length === 1 ? "" : "s"} played this year
      </p>
      <button
        type="button"
        className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? "Hide completed tournaments" : "Show completed tournaments"}
      </button>
      {open ? (
        <ul className="max-h-80 space-y-3 overflow-y-auto">
          {thisYearEvents.map((event, index) => (
            <li key={`${event.name}-${event.date}-${index}`} className="rounded-xl bg-inset px-4 py-3">
              <p className="font-semibold">{event.name}</p>
              <p className="text-sm text-muted">
                {formatDate(event.date)}
                {event.location ? <> · <LocationRegion location={event.location} /></> : ""}
                {event.place ? ` · Place ${event.place}` : ""}
                {event.tier ? ` · ${event.tier}` : ""}
                {event.division ? ` · ${event.division}` : ""}
                {event.points != null ? ` · ${event.points} pts` : ""}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
