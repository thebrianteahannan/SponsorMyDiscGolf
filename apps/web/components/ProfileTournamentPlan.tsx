"use client";

import LocationRegion from "@/components/LocationRegion";

import Link from "next/link";
import { useEffect, useState } from "react";
import DesiredTournamentEditor from "@/components/DesiredTournamentEditor";
import TournamentOfferInbox from "@/components/TournamentOfferInbox";
import TournamentSponsorActions from "@/components/TournamentSponsorActions";
import TournamentCalendar, { type CalendarTournament } from "@/components/TournamentCalendar";
import {
  dateRange,
  EMPTY_PLAN,
  emptyDesired,
  EXPENSE_CATEGORIES,
  hasExpenses,
  localToday,
  money,
  sameTournament,
  scheduledId,
  tournamentTotal,
  type DesiredTournament,
  type TournamentPlanData,
} from "@/lib/desiredTournaments";
import { tournamentPlanRequest } from "@/lib/tournamentPlanClient";
import type { PlayerProfile, Tournament } from "@/lib/types";

function ExpenseDetails({ event }: { event: DesiredTournament }) {
  const total = tournamentTotal(event);
  return (
    <>
      {hasExpenses(event) ? (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {EXPENSE_CATEGORIES.filter(({ key }) => event.expenses[key] !== undefined).map(({ key, label }) => (
            <div key={key}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-sm">{money(event.expenses[key] ?? 0)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-sm text-muted">Expected expenses not listed yet.</p>
      )}
      {event.funded > 0 ? (
        <p className="mt-2 text-sm text-muted">
          {money(event.funded)} covered · <span className="text-ink">{money(Math.max(0, total - event.funded))} still needed</span>
        </p>
      ) : null}
      {event.plan ? <p className="mt-3 whitespace-pre-wrap text-sm"><span className="font-semibold">Plan: </span>{event.plan}</p> : null}
    </>
  );
}

export default function ProfileTournamentPlan({
  player,
  isOwner,
  showScheduled = true,
}: {
  player: PlayerProfile;
  isOwner: boolean;
  showScheduled?: boolean;
}) {
  const [data, setData] = useState<TournamentPlanData>(EMPTY_PLAN);
  const [loading, setLoading] = useState(Boolean(isOwner || (player.id && !player.id.startsWith("pdga-"))));
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<DesiredTournament | null>(null);
  const [editingPlan, setEditingPlan] = useState(false);
  const [planDraft, setPlanDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const registered = Boolean(isOwner || (player.id && !player.id.startsWith("pdga-")));

  useEffect(() => {
    if (!registered) return;
    let active = true;
    const load = () => {
      tournamentPlanRequest(isOwner ? undefined : player.slug)
        .then((plan) => {
          if (active) {
            setData(plan);
            setError("");
          }
        })
        .catch((err: unknown) => {
          if (active) setError(err instanceof Error ? err.message : "Could not load the tournament plan.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, [registered, isOwner, player.slug]);

  const today = localToday();
  const upcoming = player.upcomingTournaments ?? [];
  const saved = data.tournaments.filter((event) => (event.endDate || event.date) >= today);
  const findSaved = (event: Tournament) =>
    data.tournaments.find((item) => item.id === scheduledId(event)) ??
    data.tournaments.find((item) => sameTournament(item, event));
  const isScheduled = (event: DesiredTournament) =>
    Boolean(event.scheduled) || upcoming.some((item) => sameTournament(item, event));
  const desired = saved.filter((event) => !isScheduled(event));
  const scheduled = upcoming.map((event) => ({ event, details: findSaved(event) }));

  // Include saved expenses for scheduled events that are no longer in the PDGA list.
  const extraScheduled = saved.filter(
    (event) => event.scheduled && !upcoming.some((item) => findSaved(item)?.id === event.id),
  );

  const calendar: CalendarTournament[] = [
    ...scheduled
      .filter(({ event, details }) => (details?.endDate || event.date) >= today)
      .map(({ event, details }, index) => ({
        id: details?.id ?? `upcoming-${index}-${event.date}`,
        name: event.name,
        date: event.date,
        endDate: details?.endDate,
        location: event.location,
        desired: false,
        total: details ? tournamentTotal(details) : undefined,
        hasExpenses: details ? hasExpenses(details) : false,
      })),
    ...extraScheduled.map((event) => ({
      id: event.id,
      name: event.name,
      date: event.date,
      endDate: event.endDate,
      location: event.location,
      desired: false,
      total: tournamentTotal(event),
      hasExpenses: hasExpenses(event),
    })),
    ...desired.map((event) => ({
      id: event.id,
      name: event.name,
      date: event.date,
      endDate: event.endDate,
      location: event.location,
      desired: true,
      total: tournamentTotal(event),
      hasExpenses: hasExpenses(event),
    })),
  ];

  const desiredTotal = desired.reduce((sum, event) => sum + tournamentTotal(event), 0);
  const desiredRemaining = desired.reduce((sum, event) => sum + Math.max(0, tournamentTotal(event) - event.funded), 0);
  const allTotal = saved.reduce((sum, event) => sum + tournamentTotal(event), 0);
  const scheduledTotal = allTotal - desiredTotal;
  const missing = desired.filter((event) => !hasExpenses(event)).length;

  async function change(body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      setData(await tournamentPlanRequest(undefined, body));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the tournament plan.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function reloadPlan() {
    void tournamentPlanRequest(isOwner ? undefined : player.slug).then(setData).catch(() => undefined);
  }

  function editScheduled(event: Tournament, details?: DesiredTournament) {
    setEditing(
      details ?? {
        ...emptyDesired({ id: scheduledId(event), ...event, endDate: event.date }),
        scheduled: true,
      },
    );
  }

  const showPlan = isOwner || saved.length > 0 || Boolean(data.plan);

  return (
    <div className="space-y-6">
      {isOwner ? <TournamentOfferInbox onChange={reloadPlan} /> : null}
      {showScheduled ? (
        <section className="rounded-2xl border border-line bg-card p-5">
          <h2 className="font-display text-2xl text-forest-dark">Upcoming tournaments</h2>
          <div className="mt-3">
            {upcoming.length ? (
              <ul className="space-y-3">
                {scheduled.map(({ event, details }) => (
                  <li key={`${event.name}-${event.date}`} className="rounded-xl bg-inset px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{event.name}</p>
                        <p className="text-sm text-muted">
                          {dateRange({ date: event.date, endDate: details?.endDate })} · <LocationRegion location={event.location} />
                        </p>
                      </div>
                      {details && hasExpenses(details) ? <p className="font-semibold text-neon">{money(tournamentTotal(details))}</p> : null}
                    </div>
                    {details ? <ExpenseDetails event={details} /> : null}
                    {isOwner && !loading && (details?.endDate || event.date) >= today ? (
                      <div className="mt-2 flex gap-4 text-sm font-semibold">
                        <button type="button" className="text-forest" onClick={() => editScheduled(event, details)}>
                          {details ? "Edit expenses and plan" : "Add expenses"}
                        </button>
                        {details ? (
                          <button type="button" disabled={busy} className="text-muted hover:text-ink" onClick={() => void change({ action: "delete", id: details.id })}>
                            Remove expenses
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">No upcoming events listed.</p>
            )}
          </div>
        </section>
      ) : null}

      {error ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}

      {showPlan ? (
        <section id="desired-tournaments" className="scroll-mt-24 rounded-2xl border border-line bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl text-forest-dark">Upcoming desired tournaments</h2>
            {isOwner ? (
              <Link href="/tournaments" className="rounded-full bg-neon px-4 py-2 text-sm font-bold text-desk">
                Find tournaments
              </Link>
            ) : null}
          </div>
          <p className="mt-2 text-sm text-muted">Tournaments {isOwner ? "you want" : `${player.name.split(" ")[0] || "this player"} wants`} to play in and would like support for.</p>

          {loading ? <p className="mt-4 text-sm text-muted">Loading tournament plan…</p> : null}

          {!loading && (saved.length > 0 || data.plan) ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Summary label="Desired expenses" value={money(desiredTotal)} />
              <Summary label="Still needed for desired" value={money(desiredRemaining)} />
              <Summary label="All upcoming expenses" value={money(allTotal)} />
            </div>
          ) : null}
          {!loading && scheduledTotal > 0 ? (
            <p className="mt-2 text-xs text-muted">All upcoming expenses include {money(scheduledTotal)} for scheduled tournaments.</p>
          ) : null}
          {!loading && missing > 0 ? (
            <p className="mt-2 text-xs text-muted">
              {missing} desired tournament{missing === 1 ? " has" : "s have"} no expense estimate yet.
            </p>
          ) : null}

          {!loading && (isOwner || data.plan) ? (
            <div className="mt-4 rounded-xl border border-line px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">Tournament plan</h3>
                {isOwner && !editingPlan ? (
                  <button
                    type="button"
                    className="text-sm font-semibold text-forest"
                    onClick={() => {
                      setPlanDraft(data.plan);
                      setEditingPlan(true);
                    }}
                  >
                    {data.plan ? "Edit plan" : "Add plan"}
                  </button>
                ) : null}
              </div>
              {editingPlan ? (
                <div className="mt-2">
                  <textarea
                    aria-label="Tournament plan"
                    rows={4}
                    maxLength={3000}
                    className="w-full rounded-lg border border-line bg-inset px-3 py-2"
                    placeholder="Describe your goals for the season, which tournaments are a priority, and how sponsors can help."
                    value={planDraft}
                    onChange={(e) => setPlanDraft(e.target.value)}
                  />
                  <div className="mt-2 flex gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded-full bg-neon px-4 py-1.5 text-sm font-bold text-desk"
                      onClick={async () => {
                        if (await change({ action: "plan", plan: planDraft })) setEditingPlan(false);
                      }}
                    >
                      Save plan
                    </button>
                    <button type="button" disabled={busy} className="text-sm text-muted" onClick={() => setEditingPlan(false)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <p className={`mt-1 whitespace-pre-wrap text-sm ${data.plan ? "" : "text-muted"}`}>
                  {data.plan || "Share your goals and priorities for upcoming tournaments."}
                </p>
              )}
            </div>
          ) : null}

          {!loading && desired.length ? (
            <ul className="mt-4 space-y-3">
              {desired.map((event) => (
                <li key={event.id} className="rounded-xl bg-inset px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 break-words">
                      <p className="font-semibold">
                        {/^pdga-\d+$/.test(event.id) ? (
                          <a href={`https://www.pdga.com/tour/event/${event.id.slice(5)}`} target="_blank" rel="noreferrer" className="hover:text-neon hover:underline">
                            {event.name}
                          </a>
                        ) : event.name}
                      </p>
                      <p className="text-sm text-muted">
                        {dateRange(event)}{event.location ? <> · <LocationRegion location={event.location} /></> : ""}
                      </p>
                    </div>
                    {hasExpenses(event) ? (
                      <div className="shrink-0 text-right">
                        <p className="font-semibold text-gold">{money(tournamentTotal(event))}</p>
                        <p className="text-xs text-muted">Expected total</p>
                      </div>
                    ) : null}
                  </div>
                  <ExpenseDetails event={event} />
                  {isOwner ? (
                    <div className="mt-3 flex gap-4 text-sm font-semibold">
                      <button type="button" className="text-forest" onClick={() => setEditing(event)}>Edit</button>
                      <button type="button" disabled={busy} className="text-muted hover:text-ink" onClick={() => void change({ action: "delete", id: event.id })}>Remove</button>
                    </div>
                  ) : (
                    <TournamentSponsorActions player={player} event={event} onPaid={reloadPlan} />
                  )}
                </li>
              ))}
            </ul>
          ) : !loading ? (
            <p className="mt-4 text-sm text-muted">No desired tournaments listed yet.</p>
          ) : null}

          {!loading && !showScheduled ? (
            <div className="mt-4 space-y-3">
              {scheduled.filter(({ event }) => event.date >= today).map(({ event, details }) => (
                <div key={`${event.name}-${event.date}`} className="rounded-xl bg-inset px-4 py-3">
                  <p className="text-xs uppercase tracking-wide text-neon">Scheduled tournament</p>
                  <div className="flex justify-between gap-2">
                    <p className="font-semibold">{event.name}</p>
                    {details && hasExpenses(details) ? <span>{money(tournamentTotal(details))}</span> : null}
                  </div>
                  <p className="text-sm text-muted">{dateRange({ date: event.date, endDate: details?.endDate })}</p>
                  {details ? <ExpenseDetails event={details} /> : null}
                  <button type="button" className="mt-2 text-sm font-semibold text-forest" onClick={() => editScheduled(event, details)}>
                    {details ? "Edit expenses and plan" : "Add expenses"}
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {!loading && extraScheduled.length ? (
            <ul className="mt-4 space-y-3">
              {extraScheduled.map((event) => (
                <li key={event.id} className="rounded-xl bg-inset px-4 py-3">
                  <p className="text-xs uppercase tracking-wide text-neon">Scheduled tournament</p>
                  <p className="font-semibold">{event.name}</p>
                  <p className="text-sm text-muted">{dateRange(event)} · {money(tournamentTotal(event))}</p>
                  <ExpenseDetails event={event} />
                  {isOwner ? (
                    <div className="mt-2 flex gap-4 text-sm font-semibold">
                      <button type="button" className="text-forest" onClick={() => setEditing(event)}>Edit</button>
                      <button type="button" disabled={busy} className="text-muted" onClick={() => void change({ action: "delete", id: event.id })}>Remove</button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {!loading && (calendar.length > 0 || (isOwner && saved.length > 0)) ? <TournamentCalendar events={calendar} /> : null}

      {editing ? (
        <DesiredTournamentEditor
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={(plan) => {
            setData(plan);
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-inset px-3 py-3">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 font-sport text-2xl font-bold text-neon">{value}</p>
    </div>
  );
}
