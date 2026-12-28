"use client";

import { useEffect, useMemo, useState } from "react";
import { withShirtPrint } from "@/lib/game/avatar";
import CoursePicker from "./CoursePicker";
import GamePlay from "./GamePlay";
import HoleEditor from "./HoleEditor";
import Link from "next/link";
import { FullscreenMenuContext } from "./FullscreenGame";
import { clearGameReturn, GameHoleContext, getGameReturn, retainGameReturn } from "./gameReturn";
import fullscreenStyles from "./fullscreen.module.css";
import dynamic from "next/dynamic";
import useAvatar from "@/components/avatar/useAvatar";
import { STARTER_HOLE, holeLength, parseHole, type Hole } from "@/lib/game/holes";
import { formatDistance, useDistanceUnit } from "@/lib/game/units";

const AvatarEditor = dynamic(() => import("@/components/avatar/AvatarEditor"), { ssr: false });

type View = "play" | "courses" | "create" | "avatar";
const STORAGE = "smdg-custom-holes";

export default function DiscGolfGame() {
  const unit = useDistanceUnit();
  const [view, setView] = useState<View>("play");
  const [active, setActive] = useState<{ hole: Hole; key: number; notice?: string }>({ hole: STARTER_HOLE, key: 0 });
  const [custom, setCustom] = useState<Hole[]>([]);
  const [editing, setEditing] = useState<Hole | null>(null);
  const [error, setError] = useState("");
  const avatarState = useAvatar();
  const gameAvatar = useMemo(() => withShirtPrint(avatarState.avatar, avatarState.shirtPrint), [avatarState.avatar, avatarState.shirtPrint]);

  useEffect(() => {
    retainGameReturn();
    const returned = getGameReturn();
    let mounted = true;
    if (returned?.hole) {
      const hole = returned.hole;
      void Promise.resolve().then(() => {
        if (mounted) setActive((a) => a.key === 0 && hole.id !== a.hole.id ? { hole, key: 1 } : a);
      });
    }
    return () => {
      mounted = false;
      clearGameReturn();
    };
  }, []);

  useEffect(() => {
    let activeLoad = true;
    try {
      const raw = window.localStorage.getItem(STORAGE);
      const data: unknown = raw ? JSON.parse(raw) : [];
      const holes = Array.isArray(data) ? data.flatMap((h) => {
        const parsed = parseHole(h);
        return parsed ? [parsed] : [];
      }) : [];
      void Promise.resolve().then(() => {
        if (activeLoad) setCustom(holes);
      });
    } catch {
      // The starter hole remains available.
    }
    return () => { activeLoad = false; };
  }, []);

  function play(hole: Hole, notice?: string) {
    setActive((a) => ({ hole, key: a.key + 1, notice }));
    setView("play");
  }

  function store(next: Hole[]) {
    setCustom(next);
    try {
      window.localStorage.setItem(STORAGE, JSON.stringify(next));
      setError("");
      return true;
    } catch {
      setError("Could not save your holes in this browser.");
      return false;
    }
  }

  function save(hole: Hole) {
    const next = [hole, ...custom.filter((h) => h.id !== hole.id)].slice(0, 50);
    const saved = store(next);
    play(hole, saved ? "Your hole was saved." : "Your hole could not be saved in this browser.");
  }

  const tab = (id: View, label: string) => (
    <button
      type="button"
      aria-pressed={view === id}
      onClick={() => {
        if (id === "create") setEditing(null);
        setView(id);
      }}
      className={`rounded-full border px-4 py-2 text-sm font-semibold ${
        view === id ? "border-neon bg-neon text-desk" : "border-line bg-card text-ink hover:border-neon"
      }`}
    >
      {label}
    </button>
  );

  const fullscreenMenu = (
    <div className={fullscreenStyles.menu}>
      {tab("courses", "Choose a course")}
      {tab("create", "Create a hole")}
      {tab("avatar", avatarState.avatar ? "Edit avatar" : "Create avatar")}
      {active.hole.id !== STARTER_HOLE.id ? (
        <button type="button" onClick={() => play(STARTER_HOLE)} className="rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold">
          Play starter hole
        </button>
      ) : null}
      {custom.length ? (
        <>
          <h3 className="mt-3 font-display text-lg">My custom holes</h3>
          {custom.map((h) => (
            <div key={h.id} className="rounded-lg border border-line bg-inset p-3">
              <p className="mb-2 text-sm font-semibold">{h.name}</p>
              <div className="flex gap-3 text-sm">
                <button type="button" className="text-neon" onClick={() => play(h)}>Play</button>
                <button type="button" onClick={() => { setEditing(h); setView("create"); }}>Edit</button>
              </div>
            </div>
          ))}
        </>
      ) : null}
      <Link href="/" className="mt-3 rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold">Back to home</Link>
    </div>
  );

  return (
    <FullscreenMenuContext.Provider value={{ visible: view === "play", items: fullscreenMenu }}>
    <GameHoleContext.Provider value={active.hole}>
    <div className="mx-auto max-w-[1500px] px-3 py-5 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl sm:text-4xl">Disc Golf Game</h1>
        <div className="flex flex-wrap gap-2">
          {tab("play", "Play")}
          {tab("courses", "Choose a course")}
          {tab("create", "Create a hole")}
          {tab("avatar", avatarState.avatar ? "Edit avatar" : "Create avatar")}
        </div>
      </div>
      {error ? <p role="alert" className="mb-3 text-sm text-[#ff8f8f]">{error}</p> : null}

      <div hidden={view !== "play"}>
        <GamePlay key={active.key} hole={active.hole} notice={active.notice} avatar={gameAvatar} />
        {active.hole.id !== STARTER_HOLE.id ? (
          <button type="button" onClick={() => play(STARTER_HOLE)} className="mt-4 rounded-full border border-line px-4 py-2 text-sm">
            Play starter hole
          </button>
        ) : null}
      </div>

      {view === "courses" ? (
        <CoursePicker
          onPlay={(course, generated) => {
            if (course.holes[0]) {
              play(course.holes[0], generated ? "New course map generated and saved." : "Loaded the saved course map.");
            } else {
              setError("This course has no playable holes.");
            }
          }}
        />
      ) : null}

      {view === "avatar" ? (
        <section className="mx-auto max-w-4xl rounded-xl border border-line bg-card p-4 sm:p-5">
          <h2 className="mb-4 font-display text-2xl">Your avatar</h2>
          {avatarState.loaded ? (
            <>
              {avatarState.error ? <p role="alert" className="mb-3 text-sm text-[#ff8f8f]">{avatarState.error}</p> : null}
              <AvatarEditor
                key={avatarState.userId ?? "guest"}
                initial={avatarState.avatar}
                loggedIn={Boolean(avatarState.userId)}
                shirtPrint={avatarState.shirtPrint}
                onSave={async (avatar) => {
                  await avatarState.save(avatar);
                  setView("play");
                }}
                onCancel={() => setView("play")}
              />
            </>
          ) : <p className="text-sm text-muted">Loading avatar…</p>}
        </section>
      ) : null}

      {view === "create" ? (
        <HoleEditor key={editing?.id ?? "new"} initial={editing} onSave={save} />
      ) : null}

      {custom.length && view !== "courses" ? (
        <section className="mt-6 rounded-xl border border-line bg-card p-4">
          <h2 className="mb-3 font-display text-xl">My custom holes</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {custom.map((h) => (
              <div key={h.id} className="rounded-lg border border-line bg-inset p-3">
                <div className="font-semibold">{h.name}</div>
                <div className="text-sm text-muted">{formatDistance(holeLength(h), unit)} · Par {h.par}</div>
                <div className="mt-2 flex gap-3 text-sm">
                  <button type="button" className="text-neon" onClick={() => play(h)}>Play</button>
                  <button type="button" className="text-ink" onClick={() => { setEditing(h); setView("create"); window.scrollTo({ top: 0 }); }}>Edit</button>
                  <button
                    type="button"
                    className="text-muted"
                    onClick={() => {
                      if (window.confirm(`Delete "${h.name}"?`)) {
                        store(custom.filter((item) => item.id !== h.id));
                        if (editing?.id === h.id) {
                          setEditing(null);
                        }
                      }
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
    </GameHoleContext.Provider>
    </FullscreenMenuContext.Provider>
  );
}
