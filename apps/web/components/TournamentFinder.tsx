"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import DesiredTournamentEditor from "@/components/DesiredTournamentEditor";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { useTournamentSuggestions } from "@/components/useTournamentSuggestions";
import {
  dateRange,
  EMPTY_PLAN,
  emptyDesired,
  localToday,
  type DesiredTournament,
  type FoundTournament,
  type TournamentPlanData,
} from "@/lib/desiredTournaments";
import { getCurrentUser } from "@/lib/storage";
import { tournamentPlanRequest } from "@/lib/tournamentPlanClient";
import { stateFromHometown, US_STATES } from "@/lib/usStates";

type Filters = { q: string; state: string; month: string; tier: string; classification: string };
type Result = { tournaments: FoundTournament[]; page: number; hasMore: boolean; total: number };

const inputClass = "mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2 text-ink";
const states = [...US_STATES].sort((a, b) => a.name.localeCompare(b.name));

export default function TournamentFinder() {
  useBrowserStorage();
  const [user] = useState(() => getCurrentUser());
  const [filters, setFilters] = useState<Filters>(() => ({
    q: "",
    state: stateFromHometown(getCurrentUser()?.profile.hometown ?? ""),
    month: "",
    tier: "",
    classification: "",
  }));
  const [search, setSearch] = useState({ filters, page: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<TournamentPlanData>(EMPTY_PLAN);
  const [editing, setEditing] = useState<DesiredTournament | null>(null);
  const [message, setMessage] = useState("");
  const [suggestedOnly, setSuggestedOnly] = useState(() => Boolean(user));
  const [suggestedPage, setSuggestedPage] = useState(0);
  const suggestions = useTournamentSuggestions(Boolean(user), search.filters);

  useEffect(() => {
    if (!user) return;
    let active = true;
    tournamentPlanRequest()
      .then((data) => {
        if (active) setPlan(data);
      })
      .catch(() => {
        if (active) setMessage("Could not load your saved tournaments.");
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ ...search.filters, page: String(search.page) });
    fetch(`/api/tournaments?${params}`, { signal: controller.signal })
      .then(async (response) => {
        const data = (await response.json()) as Result & { error?: string };
        if (!response.ok) throw new Error(data.error || "Could not load tournaments.");
        setResult(data);
        setError("");
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setResult(null);
          setError(err instanceof Error ? err.message : "Could not load tournaments.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [search]);

  function run(next: Filters, page = 0) {
    setSuggestedPage(0);
    setLoading(true);
    setSearch({ filters: next, page });
  }

  function update(key: keyof Filters, value: string) {
    const next = { ...filters, [key]: value };
    setFilters(next);
    if (key !== "q") run(next);
  }

  const suggestedPageSize = 10;
  const visibleTournaments = suggestedOnly
    ? suggestions.tournaments.slice(suggestedPage * suggestedPageSize, (suggestedPage + 1) * suggestedPageSize)
    : result?.tournaments ?? [];
  const visibleLoading = suggestedOnly ? suggestions.loading : loading;
  const visibleError = suggestedOnly ? suggestions.error : error;
  const visibleTotal = suggestedOnly ? suggestions.tournaments.length : result?.total ?? 0;
  const visiblePage = suggestedOnly ? suggestedPage : result?.page ?? 0;
  const visibleHasMore = suggestedOnly ? (suggestedPage + 1) * suggestedPageSize < suggestions.tournaments.length : Boolean(result?.hasMore);

  function changePage(page: number) {
    if (suggestedOnly) setSuggestedPage(page);
    else run(search.filters, page);
    window.scrollTo({ top: 0 });
  }

  const profileHref = user?.profile.slug ? `/players/${user.profile.slug}#desired-tournaments` : "/profile";

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl text-forest-dark">Find tournaments</h1>
          <p className="mt-2 max-w-2xl text-muted">
            Pick upcoming tournaments you want to play in, even if you still need the money to register. Add your expected expenses and plan to your profile.
          </p>
        </div>
        {user ? <Link href={profileHref} className="font-semibold text-forest hover:underline">View my tournament plan</Link> : null}
      </div>

      {!user ? (
        <p className="mt-5 rounded-xl border border-line bg-card p-4 text-sm text-muted">
          <Link href="/login" className="font-semibold text-forest">Log in</Link> or{" "}
          <Link href="/profile" className="font-semibold text-forest">create a profile</Link> to see suggested tournaments and save tournaments to your profile.
        </p>
      ) : null}

      <form
        className="mt-6 grid gap-3 rounded-2xl border border-line bg-card p-5 sm:grid-cols-2 lg:grid-cols-6"
        onSubmit={(event) => {
          event.preventDefault();
          run(filters);
        }}
      >
        <label className="block text-sm lg:col-span-2">
          Tournament name
          <input className={inputClass} type="search" placeholder="Search tournaments" value={filters.q} onChange={(e) => update("q", e.target.value)} />
        </label>
        <label className="block text-sm">
          State
          <select className={inputClass} value={filters.state} onChange={(e) => update("state", e.target.value)}>
            <option value="">All locations</option>
            {states.map((state) => <option key={state.abbr} value={state.abbr}>{state.name}</option>)}
          </select>
        </label>
        <label className="block text-sm">
          Month
          <input type="month" className={inputClass} min={localToday().slice(0, 7)} value={filters.month} onChange={(e) => update("month", e.target.value)} />
        </label>
        <label className="block text-sm">
          Tier
          <select className={inputClass} value={filters.tier} onChange={(e) => update("tier", e.target.value)}>
            <option value="">All tiers</option>
            <option value="M">Major</option>
            <option value="NT">National Tour</option>
            <option value="ES">Elite Series</option>
            {["A", "B", "C", "XA", "XB", "XC"].map((tier) => <option key={tier} value={tier}>{tier}-tier</option>)}
            <option value="L">League</option>
          </select>
        </label>
        <label className="block text-sm">
          Classification
          <select className={inputClass} value={filters.classification} onChange={(e) => update("classification", e.target.value)}>
            <option value="">All</option>
            <option value="Pro">Pro</option>
            <option value="Am">Amateur</option>
            <option value="Pro-Am">Pro-Am</option>
          </select>
        </label>
        <div className="flex flex-wrap gap-3 sm:col-span-2 lg:col-span-6">
          <button type="submit" className="rounded-full bg-neon px-5 py-2 text-sm font-bold text-desk">Search</button>
          <button
            type="button"
            className="rounded-full border border-line px-4 py-2 text-sm font-semibold"
            onClick={() => {
              const cleared = { q: "", state: "", month: "", tier: "", classification: "" };
              setFilters(cleared);
              run(cleared);
            }}
          >
            Clear filters
          </button>
          {user ? (
            <button type="button" className="ml-auto px-2 py-2 text-sm font-semibold text-forest" onClick={() => setEditing(emptyDesired())}>
              Add a tournament manually
            </button>
          ) : null}
        </div>
      </form>

      {message ? (
        <p role="status" className="mt-4 text-sm text-neon">
          {message} {user ? <Link href={profileHref} className="ml-1 underline">View profile</Link> : null}
        </p>
      ) : null}

      {user ? (
        <div className="mt-6">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Tournament views">
            <button
              type="button"
              aria-pressed={!suggestedOnly}
              onClick={() => setSuggestedOnly(false)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold ${!suggestedOnly ? "border-neon bg-neon text-desk" : "border-line text-ink"}`}
            >
              All tournaments
            </button>
            <button
              type="button"
              aria-pressed={suggestedOnly}
              onClick={() => setSuggestedOnly(true)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold ${suggestedOnly ? "border-neon bg-neon text-desk" : "border-line text-ink"}`}
            >
              Suggested for you{!suggestions.loading && !suggestions.error ? ` (${suggestions.tournaments.length})` : ""}
            </button>
          </div>
          <p className="mt-2 text-sm text-muted">
            Suggestions are based on your previous tournaments, locations, preferred tiers, and division.
            {suggestedOnly ? " Best matches appear first." : ""}
          </p>
          {!suggestedOnly && suggestions.error ? (
            <p role="status" className="mt-2 text-sm text-muted">
              {suggestions.error}{" "}
              <button type="button" className="font-semibold text-forest underline" onClick={suggestions.retry}>Try again</button>
            </p>
          ) : null}
        </div>
      ) : null}

      <div className={user ? "mt-4" : "mt-6"} aria-live="polite">
        {visibleLoading ? (
          <p className="text-muted">{suggestedOnly ? "Finding tournaments suggested for you…" : "Loading upcoming tournaments…"}</p>
        ) : visibleError ? (
          <div>
            <p role="alert" className="text-[#ff8f8f]">{visibleError}</p>
            <button type="button" className="mt-2 text-sm font-semibold text-forest" onClick={() => suggestedOnly ? suggestions.retry() : run(search.filters, search.page)}>Try again</button>
          </div>
        ) : visibleTournaments.length ? (
          <>
            <p className="mb-3 text-sm text-muted">
              {visibleTotal.toLocaleString()} {suggestedOnly ? "suggested" : "upcoming"} {visibleTotal === 1 ? "event" : "events"}{suggestedOnly ? "" : " on PDGA"}
            </p>
            <ul className="grid gap-4 md:grid-cols-2">
              {visibleTournaments.map((event) => {
                const saved = plan.tournaments.find((item) => item.id === event.id);
                const suggestion = suggestions.suggest?.(event);
                return (
                  <li key={event.id} className={`flex flex-col rounded-2xl border bg-card p-5 ${suggestion ? "border-neon" : "border-line"}`}>
                    {suggestion ? (
                      <div className="mb-3">
                        <span className="inline-block rounded-full bg-neon px-2.5 py-1 text-xs font-bold text-desk">Suggested for you</span>
                        <p className="mt-2 text-xs text-muted">{suggestion.reasons.join(" · ")}</p>
                      </div>
                    ) : null}
                    <p className="text-sm font-semibold text-gold">{dateRange(event)}</p>
                    <h2 className="mt-1 font-display text-xl text-forest-dark">{event.name}</h2>
                    <p className="mt-1 text-sm text-muted">{event.location}</p>
                    <p className="mt-2 text-xs text-muted">
                      {[event.tier === "L" ? "League" : event.tier ? `${event.tier}-tier` : "", event.classification].filter(Boolean).join(" · ")}
                    </p>
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
                      <a href={`https://www.pdga.com/tour/event/${event.id.slice(5)}`} target="_blank" rel="noreferrer" className="text-sm text-forest hover:underline">
                        PDGA details
                      </a>
                      {user ? (
                        <button
                          type="button"
                          className={`rounded-full px-4 py-2 text-sm font-bold ${saved ? "border border-line text-neon" : "bg-neon text-desk"}`}
                          onClick={() => setEditing(saved ?? emptyDesired(event))}
                        >
                          {saved ? "Saved · Edit" : "Add to desired tournaments"}
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="text-muted">
            {suggestedOnly ? "No suggested tournaments match these filters. Try changing the filters or viewing all tournaments." : "No upcoming tournaments match these filters."}
          </p>
        )}
      </div>

      {!visibleLoading && !visibleError && (visiblePage > 0 || visibleHasMore) ? (
        <div className="mt-6 flex items-center justify-center gap-4">
          <button type="button" disabled={visiblePage === 0} onClick={() => changePage(visiblePage - 1)} className="rounded-full border border-line px-4 py-2 text-sm disabled:opacity-40">
            Previous
          </button>
          <span className="text-sm text-muted">Page {visiblePage + 1}</span>
          <button type="button" disabled={!visibleHasMore} onClick={() => changePage(visiblePage + 1)} className="rounded-full border border-line px-4 py-2 text-sm disabled:opacity-40">
            Next
          </button>
        </div>
      ) : null}

      {editing ? (
        <DesiredTournamentEditor
          initial={editing}
          onClose={() => setEditing(null)}
          onSaved={(next) => {
            setPlan(next);
            setMessage(`${next.tournaments.find((item) => item.id === editing.id)?.name || "Tournament"} saved to your profile.`);
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}
