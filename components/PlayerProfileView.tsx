"use client";

import Link from "next/link";
import ContactForm from "@/components/ContactForm";
import PastTournamentList from "@/components/PastTournamentList";
import RatingHistoryList from "@/components/RatingHistoryList";
import PlayerAvatar from "@/components/PlayerAvatar";
import SponsorScoreBadge from "@/components/SponsorScoreBadge";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { formatDate, formatFollowers, interestLabel, youtubeId } from "@/lib/format";
import { sponsorScore } from "@/lib/sponsorScore";
import { getPlayerBySlug } from "@/lib/storage";

export default function PlayerProfileView({ slug }: { slug: string }) {
  useBrowserStorage();
  const player = getPlayerBySlug(slug);

  if (!player) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="font-display text-3xl text-forest-dark">Profile not found</h1>
        <p className="mt-2 text-muted">That player is not in this demo directory.</p>
        <Link href="/players" className="mt-4 inline-block font-semibold text-forest">
          Back to discover
        </Link>
      </div>
    );
  }

  const socials = Object.entries(player.socials).filter(([, url]) => url);
  const score = sponsorScore(player);

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:px-6 lg:grid-cols-[1.4fr_0.8fr]">
      <div className="space-y-6">
        <section className="rounded-2xl border border-line bg-card p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <PlayerAvatar name={player.name} photoUrl={player.photoUrl} size="lg" />
            <div className="flex-1">
              <p className="text-sm uppercase tracking-wide text-gold">{player.division}</p>
              <h1 className="font-display text-4xl text-forest-dark">{player.name}</h1>
              <p className="text-muted">{player.hometown}</p>
            </div>
            <SponsorScoreBadge player={player} size="lg" />
          </div>
          <p className="mt-4 text-charcoal/85">{player.bio}</p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Rating" value={String(player.rating)} />
            <Stat label="Highest" value={String(player.highestRating || player.rating)} />
            <Stat label="PDGA #" value={player.pdgaNumber || "—"} />
            <Stat label="Events this year" value={String(player.tournamentsPlayedThisYear)} />
            <Stat label="Upcoming" value={String(player.upcomingTournaments.length)} />
            <Stat label="Followers" value={score.followers ? formatFollowers(score.followers) : "—"} />
          </div>
        </section>

        <Section title="Sponsor rating">
          <p className="text-sm text-muted">
            {score.total} · {score.label}. Built from skill, tournament activity, social reach, and marketability.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <ScoreBar label="Skill" value={score.skill} max={30} />
            <ScoreBar label="Activity" value={score.activity} max={25} />
            <ScoreBar label="Reach" value={score.reach} max={30} />
            <ScoreBar label="Marketability" value={score.marketability} max={15} />
          </div>
        </Section>

        <Section title="Upcoming tournaments">
          {player.upcomingTournaments.length ? (
            <ul className="space-y-3">
              {player.upcomingTournaments.map((event) => (
                <li key={`${event.name}-${event.date}`} className="rounded-xl bg-inset px-4 py-3">
                  <p className="font-semibold">{event.name}</p>
                  <p className="text-sm text-muted">
                    {formatDate(event.date)} · {event.location}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No upcoming events listed.</p>
          )}
        </Section>

        <Section title="Past tournaments">
          <PastTournamentList
            events={player.pastTournaments ?? []}
            emptyLabel="No past events listed."
          />
        </Section>

        <Section title="Ratings history">
          <RatingHistoryList
            entries={player.ratingHistory ?? []}
            emptyLabel="No ratings history listed."
          />
        </Section>

        <Section title="Accomplishments">
          {player.accomplishments.length ? (
            <ul className="list-disc space-y-2 pl-5">
              {player.accomplishments.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No accomplishments listed yet.</p>
          )}
        </Section>

        <Section title="Videos">
          {player.videoUrls.length ? (
            <div className="space-y-4">
              {player.videoUrls.map((url) => {
                const id = youtubeId(url);
                return (
                  <div key={url}>
                    {id ? (
                      <iframe
                        title={`${player.name} video`}
                        src={`https://www.youtube.com/embed/${id}`}
                        className="aspect-video w-full rounded-xl"
                        allowFullScreen
                      />
                    ) : (
                      <a href={url} className="font-semibold text-forest" target="_blank" rel="noreferrer">
                        {url}
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-muted">No videos added yet.</p>
          )}
        </Section>
      </div>

      <aside className="space-y-6">
        <Section title="Looking for">
          <div className="flex flex-wrap gap-2">
            {player.sponsorshipInterests.map((interest) => (
              <span key={interest} className="rounded-full bg-inset px-3 py-1 text-sm">
                {interestLabel(interest)}
              </span>
            ))}
          </div>
        </Section>
        <Section title="Socials">
          {socials.length ? (
            <ul className="space-y-2">
              {socials.map(([network, url]) => (
                <li key={network}>
                  <a href={url} className="font-semibold capitalize text-forest" target="_blank" rel="noreferrer">
                    {network}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted">No social links yet.</p>
          )}
        </Section>
        <ContactForm player={player} />
      </aside>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-2xl text-forest-dark">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-inset px-3 py-3">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="font-sport text-3xl font-bold text-neon">{value}</p>
    </div>
  );
}

function ScoreBar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="rounded-xl bg-inset px-4 py-3">
      <div className="flex items-center justify-between text-sm">
        <p>{label}</p>
        <p className="font-sport font-bold text-neon">
          {value}/{max}
        </p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-card">
        <div className="h-full rounded-full bg-neon" style={{ width: `${Math.round((value / max) * 100)}%` }} />
      </div>
    </div>
  );
}
