"use client";

import type { ReactNode } from "react";
import CareerStats from "@/components/CareerStats";
import LocationPicker from "@/components/LocationPicker";
import LocationRegion from "@/components/LocationRegion";

import AccomplishmentList from "@/components/AccomplishmentList";
import PastTournamentList from "@/components/PastTournamentList";
import RatingHistoryList from "@/components/RatingHistoryList";
import WorldsQualificationCard from "@/components/WorldsQualificationCard";
import { formatDate } from "@/lib/format";
import { emptyTournament } from "@/lib/blankProfile";
import type { PlayerProfile, Tournament } from "@/lib/types";

export default function PdgaResultSections({
  profile,
  existing,
  onAddEvent,
  onTournamentChange,
  onWorldsInterestChange,
  afterUpcoming,
}: {
  profile: PlayerProfile;
  existing: boolean;
  onAddEvent: () => void;
  onTournamentChange: (index: number, key: keyof Tournament, value: string) => void;
  onWorldsInterestChange: (checked: boolean) => void;
  afterUpcoming?: ReactNode;
}) {
  return (
    <>
      <div className="mt-6">
        <WorldsQualificationCard player={profile} onInterestChange={onWorldsInterestChange} />
      </div>

      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Accomplishments</h2>
        <div className="mt-3">
          <AccomplishmentList
            items={profile.accomplishments}
            emptyLabel="Accomplishments will show up here after a PDGA lookup."
          />
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-forest-dark">Upcoming registered tournaments</h2>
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
                <div className="sm:col-span-3">
                  <LocationPicker label="Location" value={event.location} onChange={(location) => onTournamentChange(index, "location", location)} />
                </div>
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
                  {event.location ? <> · <LocationRegion location={event.location} /></> : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">No upcoming tournaments.</p>
        )}
      </section>

      {afterUpcoming}

      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Tournaments played this year</h2>
        <PastTournamentList
          events={profile.pastTournaments ?? []}
          emptyLabel="No completed tournaments this year."
        />
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Ratings history</h2>
        <RatingHistoryList
          entries={profile.ratingHistory ?? []}
          emptyLabel="PDGA ratings history will show up here after a PDGA lookup."
        />
      </section>

    </>
  );
}

export function PdgaStatsCard({ profile }: { profile: PlayerProfile }) {
  return (
    <section data-profile-section="PDGA stats" className="mt-6 rounded-2xl border border-line bg-card p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-sm text-muted">Rating</p>
          <p className="mt-1">{profile.rating || "—"}</p>
        </div>
        <div>
          <p className="text-sm text-muted">Highest rating</p>
          <p className="mt-1">{profile.highestRating || "—"}</p>
        </div>
        <div>
          <p className="text-sm text-muted">Division</p>
          <p className="mt-1">{profile.division || "—"}</p>
        </div>
        <div>
          <p className="text-sm text-muted">Tournaments this year</p>
          <p className="mt-1">{profile.tournamentsPlayedThisYear}</p>
        </div>
      </div>
      <CareerStats profile={profile} />
    </section>
  );
}

export function addEmptyTournament(profile: PlayerProfile) {
  return [...profile.upcomingTournaments, emptyTournament()];
}
