import { formatDate } from "@/lib/format";
import type { RatingHistoryEntry } from "@/lib/types";

export default function RatingHistoryList({
  entries,
  emptyLabel,
}: {
  entries: RatingHistoryEntry[];
  emptyLabel: string;
}) {
  if (!entries.length) {
    return <p className="mt-3 text-sm text-muted">{emptyLabel}</p>;
  }

  return (
    <ul className="mt-4 max-h-80 space-y-2 overflow-y-auto">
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
  );
}
