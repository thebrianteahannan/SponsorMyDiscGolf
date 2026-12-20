"use client";

import AccomplishmentList from "@/components/AccomplishmentList";
import PastTournamentList from "@/components/PastTournamentList";
import RatingHistoryList from "@/components/RatingHistoryList";
import { formatDate } from "@/lib/format";
import { emptyTournament } from "@/lib/blankProfile";
import type { PlayerProfile, Tournament } from "@/lib/types";

export default function PdgaResultSections({
  profile,
  existing,
  onAddEvent,
  onTournamentChange,
}: {
  profile: PlayerProfile;
  existing: boolean;
  onAddEvent: () => void;
  onTournamentChange: (index: number, key: keyof Tournament, value: string) => void;
}) {
  return (
    <>
      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-forest-dark">Upcoming tournaments</h2>
          {existing ? (
            <button type="button" className="text-sm font-semibold text-forest" onClick={onAddEvent}>
              Add event
            </button>
          ) : null}
        </div>
        {existing ? (
          <div className="mt-4 space-y-3">
            {profile.upcomingTournaments.map((event, index) => (
              <div key={index} className="grid gap-2 sm:grid-cols-3">
                <input
                  className="rounded-lg border border-line bg-inset px-3 py-2"
                  placeholder="Event name"
                  value={event.name}
                  onChange={(e) => onTournamentChange(index, "name", e.target.value)}
                />
                <input
                  className="rounded-lg border border-line bg-inset px-3 py-2"
                  type="date"
                  value={event.date}
                  onChange={(e) => onTournamentChange(index, "date", e.target.value)}
                />
                <input
                  className="rounded-lg border border-line bg-inset px-3 py-2"
                  placeholder="Location"
                  value={event.location}
                  onChange={(e) => onTournamentChange(index, "location", e.target.value)}
                />
              </div>
            ))}
          </div>
        ) : profile.upcomingTournaments.length ? (
          <ul className="mt-4 space-y-3">
            {profile.upcomingTournaments.map((event) => (
              <li key={`${event.name}-${event.date}`} className="rounded-xl bg-inset px-4 py-3">
                <p className="font-semibold">{event.name}</p>
                <p className="text-sm text-muted">
                  {formatDate(event.date)}
                  {event.location ? ` · ${event.location}` : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">No upcoming tournaments.</p>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Past tournaments</h2>
        <PastTournamentList
          events={profile.pastTournaments ?? []}
          emptyLabel="Past PDGA results will show up here after a PDGA lookup."
        />
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Ratings history</h2>
        <RatingHistoryList
          entries={profile.ratingHistory ?? []}
          emptyLabel="PDGA ratings history will show up here after a PDGA lookup."
        />
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Accomplishments</h2>
        <div className="mt-3">
          <AccomplishmentList
            items={profile.accomplishments}
            emptyLabel="Accomplishments will show up here after a PDGA lookup."
          />
        </div>
      </section>
    </>
  );
}

export function addEmptyTournament(profile: PlayerProfile) {
  return [...profile.upcomingTournaments, emptyTournament()];
}
