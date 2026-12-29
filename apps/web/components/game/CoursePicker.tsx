"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { GameCourse } from "@/lib/game/holes";

type Choice = { id: string; name: string; location: string };
type Saved = Choice;

export default function CoursePicker({
  onPlay,
}: {
  onPlay: (course: GameCourse, generated: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [courses, setCourses] = useState<Choice[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState("");
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    let active = true;
    void fetch("/api/game/courses")
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "Could not load courses.");
        if (active) {
          setCourses(data.courses);
          setSaved(data.saved);
        }
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Could not load courses.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function load(q: string) {
    setLoading(true);
    setError("");
    try {
      const r = await fetch(`/api/game/courses${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Could not search courses.");
      setCourses(data.courses);
      setSaved(data.saved);
      setSearched(Boolean(q));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not search courses.");
    } finally {
      setLoading(false);
    }
  }

  function search(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (q.length === 1) {
      setError("Enter at least two characters.");
      return;
    }
    void load(q);
  }

  async function choose(course: Choice) {
    if (opening) return;
    setOpening(course.id);
    setError("");
    try {
      const r = await fetch("/api/game/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: course.id, location: course.location }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Could not open this course.");
      onPlay(data.course as GameCourse, Boolean(data.generated));
      setOpening("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open this course.");
      setOpening("");
    }
  }

  const savedIds = new Set(saved.map((c) => c.id));
  const card = (c: Choice) => (
    <button
      type="button"
      key={c.id}
      disabled={Boolean(opening)}
      onClick={() => void choose(c)}
      className="rounded-xl border border-line bg-card p-4 text-left transition hover:border-neon disabled:cursor-wait disabled:opacity-60"
    >
      <span className="block font-display text-xl">{c.name}</span>
      <span className="mt-1 block text-sm text-muted">{c.location}</span>
      <span className="mt-3 block text-sm font-semibold text-neon">
        {opening === c.id
          ? savedIds.has(c.id) ? "Loading saved map…" : "Generating map…"
          : savedIds.has(c.id) ? "Play saved map" : "Generate map and play"}
      </span>
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-line bg-card p-4">
        <h2 className="font-display text-2xl">Choose a course</h2>
        <p className="mt-1 text-sm text-muted">Search for a disc golf course, park, or city. Each course starts with one hole, and generated maps are saved for future rounds.</p>
        <form onSubmit={search} className="mt-4 flex flex-wrap gap-2">
          <input
            aria-label="Search courses"
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Course name or city"
            className="min-w-0 flex-1 rounded-lg border border-line bg-inset px-3 py-2"
          />
          <button type="submit" disabled={loading || Boolean(opening)} className="rounded-full bg-neon px-5 py-2 font-semibold text-desk disabled:opacity-50">Search</button>
          {searched ? (
            <button type="button" disabled={loading || Boolean(opening)} onClick={() => { setQuery(""); void load(""); }} className="rounded-full border border-line px-4 py-2 text-sm">Show featured</button>
          ) : null}
        </form>
        {error ? <p role="alert" className="mt-3 text-sm text-[#ff8f8f]">{error}</p> : null}
      </div>

      {saved.length && !searched ? (
        <section>
          <h3 className="mb-3 font-display text-xl">Saved course maps</h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{saved.map(card)}</div>
        </section>
      ) : null}

      <section>
        <h3 className="mb-3 font-display text-xl">{searched ? "Search results" : "Courses"}</h3>
        {loading ? <p role="status" className="text-muted">Loading courses…</p> : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {courses.filter((c) => searched || !savedIds.has(c.id)).map(card)}
            </div>
            {!courses.length ? <p className="text-muted">No courses found. Try another course name or city.</p> : null}
            {!searched && courses.length > 0 && courses.every((c) => savedIds.has(c.id)) ? (
              <p className="text-sm text-muted">Search above to find more courses.</p>
            ) : null}
          </>
        )}
      </section>
      <p className="text-xs text-muted">Course search and map data © <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>.</p>
    </div>
  );
}
