"use client";

import LocationRegion from "@/components/LocationRegion";

import { useState } from "react";
import { dateRange, localToday, money, validDate } from "@/lib/desiredTournaments";
import { formatDate } from "@/lib/format";

export type CalendarTournament = {
  id: string;
  name: string;
  date: string;
  endDate?: string;
  location: string;
  desired: boolean;
  total?: number;
  hasExpenses?: boolean;
};

function iso(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function escapeIcs(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function downloadCalendar(events: CalendarTournament[]) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Sponsor My Disc Golf//Tournaments//EN", "CALENDARSCALE:GREGORIAN"];
  for (const event of events) {
    if (!validDate(event.date)) continue;
    const end = new Date(`${event.endDate && validDate(event.endDate) ? event.endDate : event.date}T00:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    const description = [
      event.desired ? "Desired tournament" : "Scheduled tournament",
      event.hasExpenses ? `Expected expenses: ${money(event.total ?? 0)}` : "",
    ].filter(Boolean).join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${encodeURIComponent(event.id)}@sponsormydiscgolf`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${event.date.replace(/-/g, "")}`,
      `DTEND;VALUE=DATE:${end.toISOString().slice(0, 10).replace(/-/g, "")}`,
      `SUMMARY:${escapeIcs(event.name + (event.desired ? " (desired)" : ""))}`,
      `LOCATION:${escapeIcs(event.location)}`,
      `DESCRIPTION:${escapeIcs(description)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  const url = URL.createObjectURL(new Blob([lines.join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "tournaments.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function TournamentCalendar({ events }: { events: CalendarTournament[] }) {
  const today = localToday();
  const valid = events.filter((event) => validDate(event.date)).sort((a, b) => a.date.localeCompare(b.date));
  const first = valid.find((event) => (event.endDate || event.date) >= today) ?? valid[0];
  const initial = first ? (first.date < today ? today : first.date) : today;
  const [month, setMonth] = useState(initial.slice(0, 7));
  const [selected, setSelected] = useState<string | null>(null);
  const [year, number] = month.split("-").map(Number);
  const days = new Date(year, number, 0).getDate();
  const offset = new Date(year, number - 1, 1).getDay();
  const monthStart = `${month}-01`;
  const monthEnd = iso(year, number - 1, days);
  const monthEvents = valid.filter((event) => event.date <= monthEnd && (event.endDate || event.date) >= monthStart);
  const listed = selected ? valid.filter((event) => event.date <= selected && (event.endDate || event.date) >= selected) : monthEvents;
  const label = new Date(year, number - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  function move(delta: number) {
    const next = new Date(year, number - 1 + delta, 1);
    setMonth(iso(next.getFullYear(), next.getMonth(), 1).slice(0, 7));
    setSelected(null);
  }

  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl text-forest-dark">Tournament calendar</h2>
        {valid.length ? (
          <button type="button" onClick={() => downloadCalendar(valid)} className="text-sm font-semibold text-forest hover:underline">
            Download calendar (.ics)
          </button>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-neon" />Scheduled</span>
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-gold" />Desired</span>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <button type="button" aria-label="Previous month" onClick={() => move(-1)} className="h-9 w-9 rounded-lg border border-line hover:border-neon">‹</button>
        <h3 className="font-semibold" aria-live="polite">{label}</h3>
        <button type="button" aria-label="Next month" onClick={() => move(1)} className="h-9 w-9 rounded-lg border border-line hover:border-neon">›</button>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <div key={day} className="py-1 text-muted">{day}</div>
        ))}
        {Array.from({ length: offset }, (_, index) => <div key={`blank-${index}`} />)}
        {Array.from({ length: days }, (_, index) => {
          const date = iso(year, number - 1, index + 1);
          const dayEvents = monthEvents.filter((event) => event.date <= date && (event.endDate || event.date) >= date);
          return (
            <button
              type="button"
              key={date}
              aria-label={`${formatDate(date)}${dayEvents.length ? `: ${dayEvents.map((event) => event.name).join(", ")}` : ""}`}
              aria-pressed={selected === date}
              onClick={() => setSelected(selected === date ? null : date)}
              className={`min-h-14 min-w-0 rounded-lg border p-1 text-left align-top sm:min-h-20 ${
                selected === date ? "border-neon bg-inset" : date === today ? "border-line bg-inset" : "border-transparent bg-inset/50"
              } hover:border-neon`}
            >
              <span className={date === today ? "font-bold text-neon" : "text-muted"}>{index + 1}</span>
              {dayEvents.map((event) => (
                <span
                  key={event.id}
                  title={event.name}
                  className={`mt-1 block truncate rounded px-1 py-0.5 text-[10px] font-semibold ${
                    event.desired ? "bg-gold/20 text-gold" : "bg-neon/15 text-neon"
                  }`}
                >
                  <span className="hidden sm:inline">{event.name}</span>
                  <span className="sm:hidden">●</span>
                </span>
              ))}
            </button>
          );
        })}
      </div>
      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{selected ? formatDate(selected) : `Events in ${label}`}</h3>
          {selected ? <button type="button" className="text-xs text-forest" onClick={() => setSelected(null)}>Show whole month</button> : null}
        </div>
        {listed.length ? (
          <ul className="mt-2 space-y-2">
            {listed.map((event) => (
              <li key={event.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-inset px-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold">{event.name}</p>
                  <p className="text-xs text-muted">
                    {dateRange(event)}{event.location ? <> · <LocationRegion location={event.location} /></> : ""}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className={event.desired ? "text-gold" : "text-neon"}>{event.desired ? "Desired" : "Scheduled"}</p>
                  {event.hasExpenses ? <p className="mt-1">{money(event.total ?? 0)}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">No tournaments {selected ? "on this day" : "this month"}.</p>
        )}
      </div>
    </section>
  );
}
