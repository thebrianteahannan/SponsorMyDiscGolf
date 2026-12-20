import { formatDate } from "@/lib/format";
import type { PastTournament } from "@/lib/types";

export default function PastTournamentList({
  events,
  emptyLabel,
}: {
  events: PastTournament[];
  emptyLabel: string;
}) {
  if (!events.length) {
    return <p className="mt-3 text-sm text-muted">{emptyLabel}</p>;
  }

  return (
    <ul className="mt-4 space-y-3">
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
  );
}
