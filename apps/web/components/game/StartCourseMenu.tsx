"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import type { Avatar } from "@/lib/game/avatar";
import type { GameCourse, Hole } from "@/lib/game/holes";
import { cleanCode, validCode } from "@/lib/game/multiplayer";
import { TEST_COURSE, roundLengthsFor, type CourseRound, type RoundLength } from "@/lib/game/rounds";
import { getCurrentUser } from "@/lib/storage";
import { currentCard, hostCard, joinCard } from "./cardSession";

type Choice = { id: string; name: string; location: string };
type Step = "mode" | "course" | "round" | "card";
const NAME = "smdg-game-card-name";

export default function StartCourseMenu({
  mode, invite, avatar, course, onMode, onRound, onHole, onCourse, onEnter, onClose,
}: {
  mode: "solo" | "card";
  invite?: string;
  avatar: Avatar | null;
  course: GameCourse;
  onMode: (mode: "solo" | "card") => void;
  onRound: (course: GameCourse, length: RoundLength) => void;
  onHole: (hole: Hole) => void;
  onCourse: (course: GameCourse, generated: boolean) => void;
  onEnter: (round: CourseRound) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>(invite ? "card" : "mode");
  const [query, setQuery] = useState("");
  const [courses, setCourses] = useState<Choice[]>([]);
  const [saved, setSaved] = useState<Choice[]>([]);
  const [opening, setOpening] = useState("");
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState(invite ?? "");
  const [busy, setBusy] = useState(false);
  const lengths = roundLengthsFor(course);
  const [length, setLength] = useState<RoundLength>(lengths[0] ?? 3);
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = panel.current;
    const stage = el?.closest("[data-game-stage]");
    const scene = stage?.querySelector("[data-game='scene']");
    if (!el || !stage || !scene) return;
    const place = () => {
      const box = stage.getBoundingClientRect();
      const hole = scene.getBoundingClientRect();
      const score = stage.querySelector("[data-game='score']")?.getBoundingClientRect();
      const camera = scene.querySelector("[data-game='camera']")?.getBoundingClientRect();
      const wind = scene.querySelector("[data-game='wind']")?.getBoundingClientRect();
      const belowWind = hole.width < 520 ? (wind?.bottom ?? hole.top) + 8 : hole.top;
      const top = Math.max(hole.top + 12, (score?.bottom ?? hole.top) + 8, (camera?.bottom ?? hole.top) + 8, belowWind) - box.top;
      el.style.top = `${top}px`;
      el.style.right = `${box.right - hole.right + 12}px`;
      el.style.maxHeight = `${Math.max(180, Math.min(hole.bottom, box.bottom) - box.top - top - 12)}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(stage);
    observer.observe(scene);
    window.addEventListener("resize", place);
    return () => { observer.disconnect(); window.removeEventListener("resize", place); };
  }, [step]);

  useEffect(() => {
    let active = true;
    void fetch("/api/game/courses").then(async (r) => {
      const data = await r.json();
      if (!active || !r.ok) return;
      setCourses(data.courses ?? []);
      setSaved(data.saved ?? []);
    }).catch(() => { if (active) setError("Could not load courses."); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => {
      let savedName = "";
      try { savedName = localStorage.getItem(NAME) ?? ""; } catch { /* Use the profile name. */ }
      setName((n) => n || getCurrentUser()?.profile?.name?.slice(0, 24) || savedName);
    });
  }, []);

  async function search(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (q.length === 1) { setError("Enter at least two characters."); return; }
    setError("");
    try {
      const r = await fetch(`/api/game/courses${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Could not search courses.");
      setCourses(data.courses ?? []);
      setSaved(data.saved ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not search courses.");
    }
  }

  async function openCourse(choice: Choice) {
    if (opening) return;
    setOpening(choice.id);
    setError("");
    try {
      const r = await fetch("/api/game/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: choice.id, location: choice.location }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "Could not open this course.");
      onCourse(data.course as GameCourse, Boolean(data.generated));
      if (mode === "card") {
        setLength(roundLengthsFor(data.course as GameCourse)[0] ?? 3);
        setStep("card");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open this course.");
    } finally {
      setOpening("");
    }
  }

  async function runCard(action: (who: string) => Promise<CourseRound>) {
    const who = name.trim();
    if (!who) { setError("Enter your name for the scorecard."); return; }
    setBusy(true); setError("");
    try {
      try { localStorage.setItem(NAME, who); } catch { /* Ignore unavailable storage. */ }
      const round = await action(who);
      onEnter({ ...round, match: currentCard()?.match ?? 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open the card.");
      setBusy(false);
    }
  }

  const steps: Step[] = mode === "card" ? ["mode", "course", "card"] : ["mode", "course", "round"];
  const index = Math.max(0, steps.indexOf(step));
  const title = step === "mode" ? "How do you want to play?"
    : step === "course" ? "Which course?"
    : step === "round" ? "How do you want to start?"
    : "Set up the card";
  const hint = step === "mode" ? "Play this hole now, or pick a course."
    : step === "course" ? "Pick a course, or search by name or city."
    : step === "round" ? "Start the practice round, or play one hole."
    : "Create a card, or join with an invite code.";
  const btn = "w-full cursor-pointer rounded-lg border border-line px-2 py-2 text-left text-xs font-semibold text-ink hover:border-neon hover:text-neon";
  const primary = "w-full cursor-pointer rounded-lg border border-neon bg-neon px-2 py-2 text-xs font-semibold text-desk";
  const savedIds = new Set(saved.map((c) => c.id));
  const listed = [...saved, ...courses.filter((c) => !savedIds.has(c.id))];

  function row(choice: Choice) {
    return (
      <button key={choice.id} type="button" disabled={Boolean(opening)} onClick={() => void openCourse(choice)} className={btn}>
        {choice.name}
        <span className="mt-0.5 block text-[11px] font-normal text-muted">
          {opening === choice.id ? "Loading map…" : choice.location}
        </span>
      </button>
    );
  }

  return (
    <>
      <style>{`[data-game-stage]:has([data-start-course-menu]) :is([data-disc-choices],[data-disc-throw],[data-throw-panel-toggle],[data-pick-disc],[data-game="hint"],[data-game-message],[data-game="actions"]){visibility:hidden}`}</style>
      <div ref={panel} data-start-course-menu="" role="dialog" aria-label="Choose a course" className="absolute right-3 top-3 z-[60] flex max-h-[min(420px,calc(100%-24px))] w-[276px] max-w-[calc(100%-16px)] flex-col gap-1 overflow-hidden rounded-xl border border-line bg-desk/95 p-1.5 text-ink shadow-lg" onPointerDown={(e) => e.stopPropagation()}>
        <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-neon">Step {index + 1} of {steps.length}</p>
        <p className="px-1 text-sm font-bold">{title}</p>
        <p className="px-1 text-[11px] text-muted">{hint}</p>
        {step === "mode" ? (
          <>
            <button type="button" className={primary} onClick={() => { onMode("solo"); setStep("course"); }}>Play alone</button>
            <button type="button" className={btn} onClick={() => { onMode("card"); setStep("course"); }}>Play with friends</button>
            <button type="button" className={btn} onClick={onClose}>Play this hole</button>
          </>
        ) : null}
        {step === "course" ? (
          <>
            <button type="button" className={btn} onClick={() => { if (mode === "card") { onCourse(TEST_COURSE, false); setLength(roundLengthsFor(TEST_COURSE)[0] ?? 3); setStep("card"); } else setStep("round"); }}>
              {TEST_COURSE.name}
              <span className="mt-0.5 block text-[11px] font-normal text-muted">Practice course</span>
            </button>
            <form onSubmit={(e) => void search(e)} className="flex gap-1">
              <input aria-label="Search courses" value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} placeholder="Course or city" className="min-w-0 flex-1 rounded-lg border border-line bg-inset px-2 py-1.5 text-xs" />
              <button type="submit" className="rounded-lg border border-neon px-2 text-xs font-semibold text-neon">Search</button>
            </form>
            <div className="flex max-h-[168px] flex-col gap-1 overflow-y-auto">{listed.map(row)}</div>
            <button type="button" className={btn} onClick={() => setStep("mode")}>Back</button>
          </>
        ) : null}
        {step === "round" ? (
          <>
            {roundLengthsFor(TEST_COURSE).map((n) => (
              <button key={n} type="button" className={primary} onClick={() => onRound(TEST_COURSE, n)}>{n}-hole round</button>
            ))}
            {TEST_COURSE.holes.map((hole, i) => (
              <button key={hole.id} type="button" className={btn} onClick={() => onHole(hole)}>Hole {i + 1} · {hole.name}</button>
            ))}
            <button type="button" className={btn} onClick={() => setStep("course")}>Back</button>
          </>
        ) : null}
        {step === "card" ? (
          <>
            <p className="px-1 text-xs text-muted">{course.name}</p>
            <input aria-label="Your name" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Name on the scorecard" className="rounded-lg border border-line bg-inset px-2 py-1.5 text-xs" />
            {lengths.length > 1 ? (
              <select aria-label="Round length" value={length} onChange={(e) => setLength(Number(e.target.value) as RoundLength)} className="rounded-lg border border-line bg-inset px-2 py-1.5 text-xs">
                {lengths.map((n) => <option key={n} value={n}>{n} holes</option>)}
              </select>
            ) : null}
            <button type="button" disabled={busy} className={primary} onClick={() => void runCard((who) => hostCard(course, length, who, avatar))}>Create {length}-hole card</button>
            <form onSubmit={(e) => { e.preventDefault(); void runCard((who) => joinCard(code, who, avatar)); }} className="flex gap-1">
              <input aria-label="Invite code" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="Invite code" className="min-w-0 flex-1 rounded-lg border border-line bg-inset px-2 py-1.5 text-xs uppercase tracking-widest" />
              <button type="submit" disabled={busy || !validCode(code)} className="rounded-lg border border-neon px-2 text-xs font-semibold text-neon disabled:opacity-50">Join</button>
            </form>
            {busy ? <p role="status" className="px-1 text-xs text-muted">Connecting…</p> : null}
            <button type="button" className={btn} onClick={() => setStep("course")}>Change course</button>
          </>
        ) : null}
        {error ? <p role="alert" className="px-1 text-xs text-[#ff8f8f]">{error}</p> : null}
      </div>
    </>
  );
}
