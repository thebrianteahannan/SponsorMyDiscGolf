"use client";

import type { Avatar } from "@/lib/game/avatar";
import type { GameCourse, Hole } from "@/lib/game/holes";
import type { CourseRound, RoundLength } from "@/lib/game/rounds";
import { TEST_COURSE } from "@/lib/game/rounds";
import CoursePicker from "./CoursePicker";
import { RoundChooser } from "./CourseRound";
import { CardLobby } from "./MultiplayerCard";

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
  const choice = (id: "solo" | "card", label: string) => (
    <button type="button" aria-pressed={mode === id} onClick={() => onMode(id)}
      className={`rounded-full border px-4 py-2 text-sm font-semibold ${mode === id ? "border-neon bg-neon text-desk" : "border-line bg-card text-ink hover:border-neon"}`}>
      {label}
    </button>
  );
  return (
    <div data-start-course-menu="" className="absolute inset-0 z-[60] overflow-y-auto bg-desk/80 p-3 sm:p-5" onPointerDown={(e) => e.stopPropagation()}>
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        <div className="rounded-xl border border-line bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl">Choose a course</h2>
              <p className="mt-1 text-sm text-muted">Pick a course, then play alone or with friends.</p>
            </div>
            <button type="button" onClick={onClose} className="rounded-full border border-line px-4 py-2 text-sm font-semibold">Play this hole</button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {choice("solo", "Play alone")}
            {choice("card", "Play with friends")}
          </div>
        </div>
        {mode === "solo" ? (
          <>
            <RoundChooser course={TEST_COURSE} onRound={onRound} onHole={onHole} />
            <CoursePicker onPlay={onCourse} />
          </>
        ) : (
          <>
            <section className="rounded-xl border border-line bg-card p-4">
              <h3 className="font-display text-xl">{course.name}</h3>
              <p className="mt-1 text-sm text-muted">{course.location}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => onCourse(TEST_COURSE, false)} className="rounded-full border border-neon px-4 py-2 text-sm font-semibold text-neon">
                  {TEST_COURSE.name}
                </button>
              </div>
            </section>
            <CoursePicker onPlay={onCourse} />
            <CardLobby key={course.id} course={course} avatar={avatar} invite={invite} onEnter={onEnter} />
          </>
        )}
      </div>
    </div>
  );
}
