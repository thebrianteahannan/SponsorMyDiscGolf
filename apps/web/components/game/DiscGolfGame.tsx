"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { withShirtPrint } from "@/lib/game/avatar";
import CoursePicker from "./CoursePicker";
import GamePlay from "./GamePlay";
import HoleEditor from "./HoleEditor";
import Link from "next/link";
import { FullscreenMenuContext, useGameFullscreen } from "./FullscreenGame";
import { clearGameReturn, GameHoleContext, getGameReturn, retainGameReturn, trackRound } from "./gameReturn";
import fullscreenStyles from "./fullscreen.module.css";
import dynamic from "next/dynamic";
import useAvatar from "@/components/avatar/useAvatar";
import { STARTER_HOLE, holeLength, parseHole, type GameCourse, type Hole } from "@/lib/game/holes";
import { TEST_COURSE, nextHole, roundLengthsFor, startRound, type CourseRound, type RoundLength } from "@/lib/game/rounds";
import { RoundChooser } from "./CourseRound";
import { CourseRoundContext } from "./roundContext";
import { AutoPilotContext } from "./autoPilotContext";
import { CardLobby } from "./MultiplayerCard";
import StartCourseMenu from "./StartCourseMenu";
import { rememberCourse } from "@/lib/game/multiplayer";
import { currentCard, joinCard, leaveCard, nextMatch, savedCard, updateCardAvatar, useCard } from "./cardSession";
import { cleanCode, validCode } from "@/lib/game/multiplayer";
import { formatDistance, useDistanceUnit } from "@/lib/game/units";

const AvatarEditor = dynamic(() => import("@/components/avatar/AvatarEditor"), { ssr: false });

type View = "play" | "courses" | "create" | "avatar";
const STORAGE = "smdg-custom-holes";

export default function DiscGolfGame() {
  const unit = useDistanceUnit();
  const [view, setView] = useState<View>("play");
  const [active, setActive] = useState<{ hole: Hole; key: number; notice?: string; round?: CourseRound | null }>(() => ({ hole: STARTER_HOLE, key: 0, round: startRound(TEST_COURSE) }));
  const [custom, setCustom] = useState<Hole[]>([]);
  const [editing, setEditing] = useState<Hole | null>(null);
  const [error, setError] = useState("");
  const [invite, setInvite] = useState("");
  const [startMenu, setStartMenu] = useState(false);
  const [autoPilot, setAutoPilot] = useState(false);
  const [startMode, setStartMode] = useState<"solo" | "card">("solo");
  const [lobbyCourse, setLobbyCourse] = useState<GameCourse>(TEST_COURSE);
  const card = useCard();
  const avatarState = useAvatar();
  const gameAvatar = useMemo(() => withShirtPrint(avatarState.avatar, avatarState.shirtPrint), [avatarState.avatar, avatarState.shirtPrint]);

  useEffect(() => {
    retainGameReturn();
    const returned = getGameReturn();
    let mounted = true;
    if (returned?.hole) {
      const hole = returned.hole;
      void Promise.resolve().then(() => {
        if (!mounted) return;
        const round = returned.round;
        if (round) setActive((a) => a.key === 0 && (round.index > 0 || round.course.id !== a.round?.course.id) ? { hole: round.holes[round.index], key: 1, round } : a);
        else setActive((a) => a.key === 0 && hole.id !== a.hole.id ? { hole, key: 1 } : a);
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

  useEffect(() => trackRound(active.round ?? null), [active.round]);

  function enterCard(round: CourseRound) {
    rememberCourse(round.course);
    setActive((a) => ({ hole: round.holes[round.index], key: a.key + 1, round }));
    setStartMenu(false);
    setView("play");
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invited = cleanCode(params.get("card") ?? "");
    const saved = savedCard();
    let mounted = true;
    void Promise.resolve().then(async () => {
      if (!mounted) return;
      if (validCode(invited)) {
        window.history.replaceState(window.history.state, "", "/game");
        if (saved?.code !== invited) { setInvite(invited); setStartMode("card"); setStartMenu(true); setView("play"); return; }
      }
      if (!saved || currentCard()) {
        if (!saved && new URLSearchParams(window.location.search).get("playAs") !== "me") setStartMenu(true);
        return;
      }
      try {
        const round = await joinCard(saved.code, saved.name, null, saved);
        if (mounted) enterCard({ ...round, match: currentCard()?.match ?? 0 });
        else void leaveCard(true);
      } catch { if (mounted) setStartMenu(true); }
    });
    return () => { mounted = false; if (currentCard()) void leaveCard(true); };
  }, []);

  useEffect(() => { if (card) updateCardAvatar(gameAvatar); }, [card, gameAvatar]);

  const cardMatch = card?.match;
  useEffect(() => {
    if (cardMatch === undefined || active.round?.match === undefined || cardMatch <= active.round.match) return;
    const round = startRound(active.round.course, active.round.holes.length as RoundLength);
    if (round) void Promise.resolve().then(() => enterCard({ ...round, match: cardMatch }));
  }, [cardMatch, active.round]);

  function play(hole: Hole, notice?: string) {
    if (currentCard()) void leaveCard();
    setAutoPilot(false);
    setActive((a) => ({ hole, key: a.key + 1, notice }));
    setStartMenu(false);
    setView("play");
  }

  function playRound(course: GameCourse, length: RoundLength = 3, notice?: string) {
    const round = startRound(course, length);
    if (!round) return play(course.holes[0], notice);
    if (currentCard()) void leaveCard();
    setAutoPilot(false);
    rememberCourse(course);
    setActive((a) => ({ hole: round.holes[0], key: a.key + 1, notice, round }));
    setStartMenu(false);
    setView("play");
  }

  function chooseCourse(course: GameCourse, generated: boolean) {
    if (!course.holes[0]) { setError("This course has no playable holes."); return; }
    const notice = course.id === TEST_COURSE.id ? undefined : generated ? "New course map generated and saved." : "Loaded the saved course map.";
    if (view === "play" && startMode === "card" && startMenu) {
      rememberCourse(course);
      setLobbyCourse(course);
      return;
    }
    const length = roundLengthsFor(course).at(-1);
    if (length) playRound(course, length, notice);
    else play(course.holes[0], notice);
  }

  const round = active.round;
  const roundContext = round ? {
    round,
    next: (strokes: number) => {
      const after = nextHole(round, strokes);
      setActive((a) => ({ hole: after.holes[after.index], key: a.key + 1, round: after }));
    },
    restart: () => {
      if (round.match !== undefined && currentCard()) {
        const again = startRound(round.course, round.holes.length as RoundLength);
        if (again) enterCard({ ...again, match: nextMatch() });
      } else playRound(round.course, round.holes.length as RoundLength);
    },
    leave: () => playRound(TEST_COURSE),
  } : null;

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
      <button type="button" onClick={() => { setView("courses"); window.setTimeout(() => document.querySelector("[data-card-lobby]")?.scrollIntoView({ block: "center" }), 50); }} className="rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold text-ink hover:border-neon">
        Play with friends
      </button>
      {tab("create", "Create a hole")}
      {tab("avatar", avatarState.avatar ? "Edit avatar" : "Create avatar")}
      {round?.course.id !== TEST_COURSE.id ? (
        <button type="button" onClick={() => playRound(TEST_COURSE)} className="rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold">
          Play test course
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
    <AutoPilotContext.Provider value={useMemo(() => ({ on: autoPilot && !card, setOn: setAutoPilot }), [autoPilot, card])}>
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
        <GameStage active={active} avatar={gameAvatar} roundContext={roundContext} onTestCourse={() => playRound(TEST_COURSE)} startMenu={view === "play" && startMenu ? (
          <StartCourseMenu
            mode={startMode}
            invite={invite}
            avatar={gameAvatar}
            course={lobbyCourse}
            onMode={setStartMode}
            onRound={playRound}
            onHole={(hole) => play(hole)}
            onCourse={chooseCourse}
            onEnter={enterCard}
            onClose={() => setStartMenu(false)}
          />
        ) : null} />
      </div>

      {view === "courses" ? (
        <div className="space-y-6">
        <RoundChooser course={TEST_COURSE} onRound={playRound} onHole={(hole) => play(hole)} />
        <CardLobby course={TEST_COURSE} avatar={gameAvatar} invite={invite} onEnter={enterCard} />
        <CoursePicker onPlay={chooseCourse} />
        </div>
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
    </AutoPilotContext.Provider>
  );
}

function GameStage({ active, avatar, roundContext, onTestCourse, startMenu }: {
  active: { hole: Hole; key: number; notice?: string; round?: CourseRound | null };
  avatar: ReturnType<typeof withShirtPrint>;
  roundContext: { round: CourseRound; next: (strokes: number) => void; restart: () => void; leave: () => void } | null;
  onTestCourse: () => void;
  startMenu: ReactNode;
}) {
  const gameRoot = useRef<HTMLDivElement>(null);
  const fs = useGameFullscreen(gameRoot);
  return (
    <>
      <div ref={gameRoot} data-game-stage="" className={`relative grid gap-4 ${fs.className}`}>
        <CourseRoundContext.Provider value={roundContext}>
          <GamePlay key={active.key} hole={active.hole} notice={active.notice} avatar={avatar} fs={fs} />
        </CourseRoundContext.Provider>
        {startMenu}
      </div>
      {active.round?.course.id !== TEST_COURSE.id ? (
        <button type="button" onClick={onTestCourse} className="mt-4 rounded-full border border-line px-4 py-2 text-sm">
          Play test course
        </button>
      ) : null}
    </>
  );
}
