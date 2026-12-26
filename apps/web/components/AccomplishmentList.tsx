type AccomplishmentKind = "rating" | "peak" | "wins" | "events" | "atier" | "worlds" | "major" | "earnings" | "title" | "other";

function classify(item: string): { kind: AccomplishmentKind; label: string; text: string } {
  const current = item.match(/^Current PDGA rating\s+(\d+)$/i);
  if (current) return { kind: "rating", label: "Current rating", text: current[1] };

  const peak = item.match(/^Career-high PDGA rating\s+(\d+)$/i) ?? item.match(/rating high of\s+(\d+)/i);
  if (peak) return { kind: "peak", label: "Career-high rating", text: peak[1] };

  const wins = item.match(/^(\d+)\s+career PDGA wins$/i);
  if (wins) return { kind: "wins", label: "Career wins", text: wins[1] };

  const events = item.match(/^(\d+)\s+career PDGA events$/i);
  if (events) return { kind: "events", label: "Career events", text: events[1] };

  const aTiers = item.match(/^(\d+)\s+career A-tier events$/i);
  if (aTiers) return { kind: "atier", label: "A-tier events", text: aTiers[1] };

  const worlds = item.match(/^(\d+)\s+World Championship appearances?$/i);
  if (worlds) return { kind: "worlds", label: "World Championship appearances", text: worlds[1] };

  const majors = item.match(/^(\d+)\s+major tournament appearances?$/i);
  if (majors) return { kind: "major", label: "Major tournaments", text: majors[1] };

  const earnings = item.match(/^Career earnings\s+(.+)$/i);
  if (earnings) return { kind: "earnings", label: "Career earnings", text: earnings[1] };

  const won = item.match(/^Won\s+(.+)$/i);
  if (won) return { kind: "title", label: "Tournament win", text: won[1] };

  if (/champion|title|win/i.test(item)) return { kind: "title", label: "Title", text: item };
  if (/rating/i.test(item)) return { kind: "rating", label: "Rating", text: item };
  return { kind: "other", label: "Highlight", text: item };
}

function Icon({ kind }: { kind: AccomplishmentKind }) {
  const className = "h-5 w-5 shrink-0 text-neon";
  if (kind === "rating" || kind === "peak") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 19V5M4 19h16" />
        <path d="M7 15l4-5 3 3 5-7" />
      </svg>
    );
  }
  if (kind === "wins" || kind === "title") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M8 4h8v3a4 4 0 0 1-8 0V4Z" />
        <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4" />
        <path d="M12 11v3M9 20h6M10 17h4v3h-4z" />
      </svg>
    );
  }
  if (kind === "events" || kind === "atier" || kind === "worlds" || kind === "major") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M8 3v4M16 3v4M4 10h16" />
      </svg>
    );
  }
  if (kind === "earnings") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="8" />
        <path d="M12 7v10M9.5 9.5c.6-1 4.4-1 4.4 1.2 0 2.4-4.4 1.4-4.4 3.6 0 2 3.8 2.1 4.6 1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 3l2.2 4.6 5 .7-3.6 3.5.9 5.1L12 14.8 7.5 17l.9-5.1L4.8 8.3l5-.7L12 3Z" />
    </svg>
  );
}

export default function AccomplishmentList({
  items,
  emptyLabel,
}: {
  items: string[];
  emptyLabel: string;
}) {
  if (!items.length) {
    return <p className="text-sm text-muted">{emptyLabel}</p>;
  }

  return (
    <ul className="grid grid-cols-2 gap-2 lg:grid-cols-3">
      {items.map((item) => {
        const accomplishment = classify(item);
        const wide = accomplishment.kind === "title" || accomplishment.kind === "other";
        return (
          <li
            key={item}
            className={`flex items-center gap-3 rounded-xl bg-inset px-3 py-2.5 ${wide ? "col-span-2 lg:col-span-3" : ""}`}
          >
            <Icon kind={accomplishment.kind} />
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wide text-muted">{accomplishment.label}</p>
              <p className="font-semibold text-ink">{accomplishment.text}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
