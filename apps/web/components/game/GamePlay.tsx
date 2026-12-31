"use client";

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import HoleMap from "./HoleMap"; import WeatherBadge from "./WeatherBadge"; import { applyLayout } from "@/lib/game/layouts";
import { CourseAdLinks, ScoreAd } from "./GameAdBanner";
import GamePopups from "./GamePopups"; import QuickThrowControls from "./QuickThrowControls";
import FullscreenGame, { type useGameFullscreen } from "./FullscreenGame";
import type { GameScene } from "./gameScene";
import type { Avatar } from "@/lib/game/avatar";
import dynamic from "next/dynamic";
import { aceDisc, type AceReplay as AceReplayData } from "@/lib/game/aces";
import { saveAce } from "@/lib/game/acesClient"; import { RoundActions, RoundCard, useHoleNumber } from "./CourseRound"; import { CardHud, cardWaiting, useRoundCard } from "./MultiplayerCard";
const AceReplay = dynamic(() => import("./AceReplay"), { ssr: false });
import { throwHandler } from "@/lib/game/shortGame"; import { updateThrowSettings, withLineUp } from "@/lib/game/lineUp"; import { isPutting } from "@/lib/game/puttingFlight";
import { limitThrow } from "@/lib/game/skillThrows"; import { resetThrowSettings } from "@/lib/game/autoDisc"; import useAutoDisc from "./useAutoDisc";
import useGimme from "./useGimme"; import SignupReminder from "./SignupReminder"; import { convertDistanceText, formatDistance, useDistanceUnit } from "@/lib/game/units";
import WaterChoice, { WATER_MESSAGE, waterDecision, type WaterDecision } from "./WaterChoice"; import LostDiscs from "./LostDiscs"; import ShotClock from "./ShotClock"; import GlowAsk from "./GlowAsk"; import { stickInTree, type StuckDisc } from "@/lib/game/stuckDisc"; import AutoPilotButton from "./AutoPilotButton"; import useAutoPilot from "./useAutoPilot"; import { AutoPilotContext } from "./autoPilotContext";
import { PlayerSkillsContext, PlayerSkillsPanel, SkillReward, usePlayerSkills } from "./PlayerSkills";
import { getCurrentUser } from "@/lib/storage"; import LightningResult from "./LightningResult"; import AnimalHitNotice from "./AnimalHitNotice"; import { hitAnimal, type AnimalStrike } from "@/lib/game/animals"; import { maybeStrike, type Lightning } from "@/lib/game/lightning";
import {
  FT, basketOf, clamp, distance, feet, formatRelative, headingTo, holeLength,
  scoreName, teeOf, type Hole, type Point,
} from "@/lib/game/holes";
import {
  DISCS, describeWind, randomWind, solvePutt,
  type Simulation, type ThrowSettings, type Wind,
} from "@/lib/game/physics";

type Round = {
  lie: Point;
  strokes: number;
  penalties: number;
  finished: boolean;
  wind: Wind;
  history: string[];
  water?: WaterDecision; stuck?: StuckDisc; marshal?: boolean; lightning?: Lightning; animal?: AnimalStrike;
};

const DEG = 180 / Math.PI;

function initialAim(hole: Hole, lie: Point) {
  const target = distance(lie, teeOf(hole)) < 0.1 && hole.path.length > 1 ? hole.path[1] : basketOf(hole);
  return Math.round(headingTo(lie, target) * DEG * 2) / 2;
}

function initialSettings(hole: Hole): ThrowSettings {
  return {
    discId: holeLength(hole) > 85 ? "driver" : holeLength(hole) > 55 ? "fairway" : "midrange", needsDisc: true,
    stability: "stock", aim: initialAim(hole, teeOf(hole)), launch: 8, hyzer: -5,
    nose: 2, velocity: 56.25, spin: 75, style: "backhand",
  };
}

function newRound(hole: Hole): Round {
  return { lie: { ...teeOf(hole) }, strokes: 0, penalties: 0, finished: false, wind: { x: 1.5, z: -1 }, history: [] };
}

export default function GamePlay({ hole: source, notice, avatar, fs }: { hole: Hole; notice?: string; avatar?: Avatar | null; fs: ReturnType<typeof useGameFullscreen> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRoot = fs.root;
  const sceneRef = useRef<GameScene | null>(null);
  const startHole = applyLayout(source);
  const [round, setRound] = useState<Round>(() => newRound(startHole));
  const [settings, setSettings] = useState<ThrowSettings>(() => initialSettings(startHole));
  const [flying, setFlying] = useState(false);
  const flyingRef = useRef(false);
  const [message, setMessage] = useState(() => distance(teeOf(startHole), basketOf(startHole)) <= 10 ? "Choose your putting style." : "Choose your throw.");
  const [previewMode, setPreviewMode] = useState<"full" | "short" | "off">("full");
  const [sceneError, setSceneError] = useState(false);
  const [sceneReady, setSceneReady] = useState(0);
  const [best, setBest] = useState<number | null>(null);
  const [lastTrail, setLastTrail] = useState<Simulation | null>(null);
  const [aceStatus, setAceStatus] = useState("");
  const [aceReplay, setAceReplay] = useState<AceReplayData | null>(null);
  const [showReplay, setShowReplay] = useState(false); const [lostHold, setLostHold] = useState(true);
  const hole = useMemo(() => applyLayout(source), [source]);

  const basket = basketOf(hole);
  const remaining = distance(round.lie, basket);
  const disc = DISCS.find((d) => d.id === settings.discId) ?? DISCS[0];
  const putting = isPutting(remaining, settings, disc.type);
  const wind = describeWind(round.wind, settings.aim); const unit = useDistanceUnit();

  const skills = usePlayerSkills(hole, round.lie, settings, round.wind); useAutoDisc({ hole, round, skills, setSettings, aimAt: initialAim });
  const simulation = skills.preview.sim, awardCoins = skills.complete;
  const preview = useMemo(() => {
    if (round.finished || previewMode === "off") return [];
    if (previewMode === "short") return simulation.frames.slice(0, Math.max(2, Math.ceil(simulation.frames.length * 0.35)));
    return simulation.frames;
  }, [simulation, previewMode, round.finished]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setRound((r) => r.strokes === 0 && !flyingRef.current ? { ...r, wind: randomWind() } : r);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`smdg-game-best-${hole.id}`);
      const value = saved ? Number(saved) : NaN;
      void Promise.resolve().then(() => setBest(Number.isFinite(value) && value > 0 ? value : null));
    } catch {
      // Scores still work when browser storage is unavailable.
    }
  }, [hole.id]);

  useEffect(() => {
    if (showReplay) return;
    let cancelled = false;
    let timer = 0;
    let attempts = 0;
    let mounted: GameScene | null = null;
    void import("./gameScene").then(({ mountGameScene }) => {
      const start = () => {
        if (cancelled || !canvasRef.current) return;
        try {
          mounted = mountGameScene(canvasRef.current, hole);
          if (!mounted && attempts++ < 20) {
            timer = window.setTimeout(start, 150);
            return;
          }
          if (!mounted) {
            setSceneError(true);
            return;
          }
          sceneRef.current = mounted;
          setSceneError(false);
          setSceneReady((n) => n + 1);
        } catch {
          setSceneError(true);
        }
      };
      start();
    }).catch(() => {
      if (!cancelled) setSceneError(true);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      mounted?.dispose();
      sceneRef.current = null;
    };
  }, [hole, showReplay]);

  useEffect(() => {
    sceneRef.current?.update({
      lie: round.lie,
      aim: settings.aim,
      preview,
      color: disc.color,
      settings,
      avatar,
      camera: "player",
      wind: round.wind,
      celebrate: round.finished && round.strokes < hole.par,
    });
  }, [round.lie, round.wind, round.finished, round.strokes, hole.par, settings, avatar, preview, disc.color, sceneReady]);

  useEffect(() => {
    sceneRef.current?.onAim((aim, launch) => {
      if (!flyingRef.current && !round.finished) setSettings((s) => ({ ...s, aim, launch: launch ?? s.launch }));
    });
    sceneRef.current?.onAngle((delta) => {
      if (!flyingRef.current && !round.finished) {
        setSettings((s) => ({ ...s, hyzer: clamp(s.hyzer + delta, -45, 45) }));
      }
    });
  }, [sceneReady, round.finished]);

  const complete = useCallback((original: Simulation) => {
    const water = original.outcome === "water" ? waterDecision(hole, original, original.next) : undefined;
    const sim = water ? { ...original, next: water.edge, message: WATER_MESSAGE } : original;
    flyingRef.current = false;
    setFlying(false);
    setLastTrail(sim);
    setMessage(sim.message);
    const penalty = sim.outcome === "water" || sim.outcome === "ob" ? 1 : 0;
    const strokes = round.strokes + (sim.lightning?.target === "player" ? 0 : 1) + penalty;
    const finished = sim.outcome === "holed";
    const nextWind = randomWind();
    const shortPutt = !finished && distance(sim.next, basketOf(hole)) <= 10;
    setRound((r) => ({
      ...r,
      water, stuck: sim.stuck, lightning: sim.lightning, animal: sim.animal,
      lie: finished ? { ...basketOf(hole) } : sim.next,
      strokes,
      penalties: r.penalties + penalty,
      finished,
      wind: finished ? r.wind : nextWind,
      history: sim.lightning?.target === "player" ? r.history : [...r.history, `${feet(sim.carried)} ft — ${sim.message}`],
    }));
    if (finished) {
      awardCoins(strokes);
      setBest((previous) => {
        const next = previous === null ? strokes : Math.min(previous, strokes);
        try {
          window.localStorage.setItem(`smdg-game-best-${hole.id}`, String(next));
        } catch {
          // Ignore unavailable browser storage.
        }
        return next;
      });
    } else {
      setSettings((s) => resetThrowSettings(hole, sim.next, s, nextWind, skills.skill, initialAim(hole, sim.next)));
      if (shortPutt) setMessage(`${sim.message} Choose your putting style.`);
    }
  }, [hole, round.strokes, awardCoins, skills.skill]);

  function throwDisc() {
    if (flyingRef.current || round.finished || round.water || round.stuck || lostHold || round.marshal || round.lightning || skills.stateRef.current.loading || cardWaiting(card) || (round.strokes > 0 && remaining <= 5 * FT)) return; if (settings.needsDisc) { setMessage(remaining <= 10 ? "Choose your putting style." : "Choose your throw."); return; } if (!settings.linedUp && !sceneError) { setMessage("Line up your throw before throwing."); return; }
    flyingRef.current = true;
    setFlying(true);
    setMessage("Disc in flight…");
    const actual = skills.execute();
    const struck = sceneRef.current && !(round.strokes === 0 && actual.sim.outcome === "holed") ? maybeStrike(hole, round.lie, actual.sim, actual.settings, round.wind, avatar) : actual.sim;
    const bonked = struck.lightning ? struck : hitAnimal(sceneRef.current ? canvasRef.current : null, hole, round.lie, struck, actual.settings, round.wind, avatar); const sim = bonked.lightning || bonked.animal ? bonked : stickInTree(hole, round.lie, actual.sim, disc.color);
    if (round.strokes === 0 && sim.outcome === "holed") {
      const userId = getCurrentUser()?.id ?? null;
      const replay = { hole, settings: { ...actual.settings }, wind: { ...round.wind }, avatar: avatar ?? null };
      setAceReplay(replay);
      setAceStatus("Saving ace…");
      void saveAce({
        replay,
        id: crypto.randomUUID(),
        holeId: hole.id,
        holeName: hole.name,
        distance: feet(holeLength(hole)),
        par: hole.par,
        disc: aceDisc(settings.discId, settings.stability),
        createdAt: new Date().toISOString(),
      }, userId)
        .then((result) => setAceStatus(result === "saved"
          ? "Ace saved to your profile."
          : "Ace saved in this browser. Log in to add it to your profile."))
        .catch(() => setAceStatus("Could not save your ace. Open your profile later to try again."));
    }
    if (sceneRef.current) sceneRef.current.play(sim, disc.color, () => complete(sim));
    else complete(sim);
  }

  useGimme({ hole, lie: round.lie, strokes: round.strokes, finished: round.finished || Boolean(round.water || round.stuck || lostHold || round.marshal || round.lightning), flying, settings, sceneRef, flyingRef, setSettings, setFlying, setMessage, complete });
  useEffect(() => {
    sceneRef.current?.onThrow(round.finished || round.water || round.stuck || lostHold || round.marshal || round.lightning ? null : withLineUp(throwHandler(throwDisc, hole, round.lie, settings, (patch) => change(patch), (text) => setMessage(text), skills.skill), { hole, lie: round.lie, settings, wind: round.wind, skill: skills.skill, change, setMessage: (text) => setMessage(text), showPreview: () => { if (previewMode === "off") setPreviewMode("full"); } }));
  });

  function restart() {
    if (flyingRef.current) return;
    const wind = randomWind(); setRound({ ...newRound(hole), wind });
    setSettings(resetThrowSettings(hole, teeOf(hole), initialSettings(hole), wind, skills.skill, initialAim(hole, teeOf(hole))));
    setMessage(distance(teeOf(hole), basketOf(hole)) <= 10 ? "Choose your putting style." : "Choose your throw.");
    setLastTrail(null);
    setAceReplay(null);
  }

  function change(patch: Partial<ThrowSettings>) {
    if (!flyingRef.current && settings.needsDisc && patch.discId !== undefined && !patch.needsDisc) setMessage("Fine-tune the throw, or throw with the defaults."); if (!flyingRef.current) setSettings((s) => updateThrowSettings(s, patch));
  }

  function lineUpPutt() {
    setSettings({ ...solvePutt(hole, round.lie, settings, round.wind), linedUp: !settings.needsDisc });
    setMessage("Putt lined up. Adjust the settings or throw.");
  }

  function suggestThrow() {
    if (remaining <= 30) {
      lineUpPutt();
      return;
    }
    const target = distance(round.lie, teeOf(hole)) < 0.1 && hole.path.length > 2
      ? hole.path[1]
      : basket;
    let bestSettings = settings;
    let bestScore = Infinity;
    const discIds = remaining > 100 ? ["driver", "fairway"] : remaining > 65 ? ["fairway", "midrange", "driver"] : ["midrange", "approach"];
    const baseAim = headingTo(round.lie, target) * DEG;
    for (const discId of discIds) {
      for (const offset of [-12, -6, 0, 6, 12]) {
        for (let velocity = 20; velocity <= 75; velocity += 5) {
          const candidate: ThrowSettings = {
            ...settings,
            discId, throwType: undefined,
            stability: "stock",
            aim: baseAim + offset,
            launch: 8,
            hyzer: -5,
            nose: 2,
            velocity,
            spin: 75,
          };
          const sim = limitThrow(hole, round.lie, candidate, round.wind, skills.skill).sim;
          const score = sim.outcome === "holed"
            ? -1
            : sim.outcome === "water" || sim.outcome === "ob"
              ? 1000
              : distance(sim.next, basket) + (target !== basket ? distance(sim.next, target) * 0.35 : 0);
          if (score < bestScore) {
            bestScore = score;
            bestSettings = candidate;
          }
        }
      }
    }
    setSettings({ ...bestSettings, linedUp: !settings.needsDisc });
    setMessage("Suggested throw selected. Adjust any setting or throw.");
  }

  const shownStrokes = round.strokes + (flying ? 1 : 0); const holeNumber = useHoleNumber(hole); const card = useRoundCard();
  const autoPilot = Boolean(useContext(AutoPilotContext)?.on); useAutoPilot({ hole, round, settings, flying, blocked: Boolean(round.water || round.stuck || lostHold || round.marshal || round.lightning || round.animal || showReplay || skills.loading || cardWaiting(card)), ready: Boolean(sceneReady || sceneError), skill: skills.skill, throwDisc, setRound, setSettings, setMessage, aimAt: initialAim });
  const relative = round.finished
    ? formatRelative(round.strokes - hole.par)
    : shownStrokes > hole.par
      ? formatRelative(shownStrokes - hole.par)
      : "—";

  const actions = (
        <div data-game="actions" className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-3">
          {flying ? null : (
            <button
              type="button"
              onClick={throwDisc}
              disabled={round.finished || cardWaiting(card) || Boolean(round.stuck || lostHold || round.marshal || round.lightning) || settings.needsDisc || (!settings.linedUp && !sceneError)}
              className="rounded-full bg-neon px-7 py-2.5 font-sport text-lg font-bold uppercase tracking-wider text-desk disabled:opacity-40"
            >
              {putting ? "Putt" : "Throw disc"}
            </button>
          )}
          {!round.finished ? (
            <>
              <button type="button" disabled={flying} onClick={() => change({ aim: Math.round(headingTo(round.lie, basket) * DEG * 2) / 2 })} className="rounded-full border border-line px-4 py-2 text-sm disabled:opacity-40">
                Aim at basket
              </button>
              <button type="button" disabled={flying} onClick={suggestThrow} className="rounded-full border border-line px-4 py-2 text-sm disabled:opacity-40">
                {remaining <= 30 ? "Line up putt" : "Suggest a throw"}
              </button>
            </>
          ) : null}
          {card ? null : <button
            type="button"
            disabled={flying}
            onClick={() => {
              if (round.strokes === 0 || round.finished || window.confirm("Restart this hole and reset your score?")) restart();
            }}
            className="ml-auto rounded-full border border-line px-4 py-2 text-sm text-muted disabled:opacity-40"
          >
            Restart hole
          </button>}
          <p role="status" className="w-full text-sm text-ink">{convertDistanceText(message, unit)}</p>
        </div>
  );

  return (
    <PlayerSkillsContext.Provider value={skills}>
      <div className="min-w-0 space-y-4">
        <div data-game="score" className="grid grid-cols-3 gap-2 rounded-xl border border-line bg-card p-3 text-center sm:grid-cols-6">
          {[
            ["Hole", holeNumber],
            ["Par", String(hole.par)],
            ["Throws", String(shownStrokes)],
            ["+/- Par", relative],
            ["To basket", round.finished ? "In" : formatDistance(remaining, unit)],
            ["Best", best === null ? "—" : `${best} (${formatRelative(best - hole.par)})`],
          ].map(([label, value]) => (
            <div key={label}>
              <div className="text-xs uppercase tracking-wider text-muted">{label}</div>
              <div data-testid={`score-${label}`} data-round-hole={label === "Hole" && holeNumber.includes("/") ? "" : undefined} className="font-display text-2xl text-ink">{value}</div>
            </div>
          ))}
        </div>

        <div data-game="scene" className="relative overflow-hidden rounded-xl border border-line bg-[#23452b]">
          <canvas ref={canvasRef} className="block h-[420px] w-full sm:h-[560px]" aria-label="3D disc golf course" />
          {sceneError ? (
            <div className="absolute inset-0 flex items-center justify-center bg-desk/80 p-6 text-center">
              3D view is unavailable. You can still play using Map &amp; score.
            </div>
          ) : null}
          <div data-game="wind" className="absolute left-3 top-3 flex items-center gap-2 rounded-lg bg-desk/85 px-3 py-2 backdrop-blur">
            <span
              aria-hidden="true"
              className="inline-block text-2xl leading-none text-neon"
              style={{ transform: `rotate(${Math.round(wind.arrow)}deg)` }}
            >
              {wind.speed ? "↑" : "•"}
            </span>
            <div>
              <div className="text-sm font-semibold">Wind {wind.speed} mph</div>
              <div className="text-xs text-muted">{wind.label}</div>
              <WeatherBadge holeId={hole.id} />
            </div>
            <div className="absolute left-0 top-full"><CardHud lie={round.lie} strokes={round.strokes} finished={round.finished} settings={settings} /></div>
          </div>
          <div data-game="camera" className="absolute right-3 top-3 flex gap-2">
          {!fs.active ? <button type="button" onClick={fs.enter} aria-label="Full screen" title="Full screen" className="flex items-center gap-1.5 rounded-lg bg-desk/85 px-3 py-2 text-sm font-semibold text-ink">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
            <span className="hidden sm:inline">Full screen</span>
          </button> : null}
          </div>

          {!flying && !round.finished && !round.stuck && !lostHold && !round.marshal && !round.lightning && !sceneError ? (
            <div data-game="hint" className="pointer-events-none absolute top-16 left-[214px] max-w-[calc(100%-226px)] max-sm:top-auto max-sm:bottom-28 max-sm:left-2 max-sm:max-w-[calc(100%-16px)] rounded-lg bg-desk/85 px-3 py-1.5 text-xs text-ink">
              Drag the trajectory line left or right to aim, up or down to change launch angle · Hover {unit === "m" ? "3–4.5 m" : "10–15 ft"} along it to adjust hyzer or anhyzer
            </div>
          ) : null}

          {!autoPilot && !flying && !round.finished && !round.water && !round.stuck && !lostHold && !round.marshal && !round.lightning && !showReplay ? <QuickThrowControls hole={hole} lie={round.lie} settings={settings} onChange={change} fullscreen={fs.active} estimatedDistance={feet(simulation.carried)} /> : null}
          <GamePopups root={gameRoot} fullscreen={fs.active} actions={actions} ads={<CourseAdLinks />} map={
        <div data-game="maps" className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="rounded-xl border border-line bg-card p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="font-display text-lg">Hole map</h2>
              <select
                aria-label="Trajectory preview"
                value={previewMode}
                onChange={(e) => setPreviewMode(e.target.value as typeof previewMode)}
                className="rounded-md border border-line bg-inset px-2 py-1 text-xs"
              >
                <option value="full">Full trajectory</option>
                <option value="short">Short trajectory</option>
                <option value="off">Hide trajectory</option>
              </select>
            </div>
            <HoleMap
              hole={hole}
              lie={round.lie}
              trail={round.finished ? lastTrail?.frames : preview}
              aim={round.finished ? undefined : settings.aim}
              draggable
              className="max-h-[420px]"
              onPick={flying || round.finished ? undefined : (p) => {
                if (distance(p, round.lie) > 0.5) change({ aim: clamp(headingTo(round.lie, p) * DEG, -180, 180) });
              }}
            />
            <p className="mt-2 text-xs text-muted">Click or drag on the map to aim. Pink marks your lie; the outlined basket is the one you are playing.</p>
          </div>
          <div className="rounded-xl border border-line bg-card p-4">
            <h2 className="font-display text-xl">{hole.name}</h2>
            <p className="mt-1 text-sm text-muted">{formatDistance(holeLength(hole), unit)} · Par {hole.par}</p>
            {notice ? <p className="mt-2 text-sm text-neon">{notice}</p> : null}
            {hole.note ? <p className="mt-2 text-xs text-muted">{hole.note}</p> : null}
            {!round.finished ? (
              <p className="mt-3 text-sm">
                {previewMode === "full"
                  ? simulation.outcome === "holed"
                    ? "Predicted flight: into the basket."
                    : `Predicted flight: ${formatDistance(simulation.carried, unit)}${simulation.treeHits ? (simulation.message.includes("sponsor sign") ? " · hits a sponsor sign" : " · hits a tree") : ""}${simulation.outcome === "water" ? " · water hazard" : simulation.mando ? " · misses the mando" : simulation.outcome === "ob" ? " · out of bounds" : ""}`
                  : settings.needsDisc ? "No disc selected" : `Selected: ${disc.type}`}
              </p>
            ) : null}
            <RoundCard finished={round.finished} strokes={round.strokes} />
            <h3 className="mb-2 mt-4 font-display text-lg">Scorecard</h3>
            {round.history.length ? (
              <ol className="max-h-64 space-y-2 overflow-auto text-sm">
                {round.history.map((item, i) => (
                  <li key={i} className="border-b border-line pb-2"><span className="mr-2 font-semibold text-neon">{i + 1}.</span>{convertDistanceText(item, unit)}</li>
                ))}
              </ol>
            ) : <p className="text-sm text-muted">Your throws will appear here.</p>}
            <p className="mt-3 text-xs text-muted">Water and out-of-bounds throws add one penalty stroke. After a water hazard, choose the edge of the water or your previous lie. Out-of-bounds throws return you to your previous lie.</p>
          </div>
        </div>
          } />
          {!showReplay ? <fieldset data-game="skills" disabled={flying} className="absolute bottom-3 left-3 z-[32] m-0 min-w-0 w-fit max-w-[calc(100%-16px)] max-h-[calc(100%-140px)] overflow-y-auto rounded-lg border-0 bg-desk/95 p-0 text-ink shadow-lg" style={fs.active ? { bottom: "calc(12px + env(safe-area-inset-bottom, 0px))", left: "calc(10px + env(safe-area-inset-left, 0px))" } : undefined} onPointerDown={(e) => e.stopPropagation()}><PlayerSkillsPanel /></fieldset> : null}
          <AutoPilotButton card={Boolean(card)} /><ShotClock round={round} setRound={setRound} setMessage={setMessage} paused={autoPilot || flying || showReplay || lostHold || cardWaiting(card) || card?.timed === false || (!sceneReady && !sceneError) || (round.strokes > 0 && remaining <= 5 * FT)} noScene={sceneError} putt={remaining <= 10} />{showReplay ? null : <GlowAsk />}<SignupReminder paused={flying || round.finished || Boolean(round.water || round.stuck || lostHold || round.marshal || round.lightning) || showReplay} />{round.animal ? <AnimalHitNotice key={round.strokes} hit={round.animal} hidden={flying || showReplay} onWatch={(r) => { setAceReplay(r); setShowReplay(true); }} onDone={() => setRound((r) => ({ ...r, animal: undefined }))} /> : null}{round.lightning && !showReplay ? <LightningResult strike={round.lightning} onWatch={(r) => { setAceReplay(r); setShowReplay(true); }} onDone={() => { setAceReplay(null); setRound((r) => ({ ...r, lightning: undefined })); }} /> : null}<LostDiscs key={hole.id} hole={hole} scene={sceneReady ? sceneRef.current : null} stuck={round.stuck} sponsor={avatar?.retrieverSponsor} hidden={showReplay || flying || Boolean(round.water || round.marshal || round.lightning)} auto={autoPilot} onHold={setLostHold} onStuckDone={(text) => { setRound((r) => ({ ...r, stuck: undefined })); setMessage(text); }} onReward={() => skills.act({ action: "found" })} /><WaterChoice hole={hole} round={round} setRound={setRound} setSettings={setSettings} setMessage={setMessage} aimAt={initialAim} />{round.finished ? (
            <div data-game="result" className="absolute inset-x-3 bottom-3 max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-xl border border-neon/50 bg-desk/95 p-4 text-center sm:inset-x-auto sm:bottom-4 sm:left-1/2 sm:w-96 sm:-translate-x-1/2">
              <h2 className="font-display text-3xl text-neon">{scoreName(round.strokes, hole.par)}</h2>
              <p className="mt-1">
                {round.strokes} {round.strokes === 1 ? "throw" : "throws"} · Par {hole.par} · {formatRelative(round.strokes - hole.par)}
              </p>
              {round.penalties ? <p className="text-sm text-muted">Includes {round.penalties} penalty {round.penalties === 1 ? "stroke" : "strokes"}.</p> : null}
              {round.strokes === 1 && aceStatus ? <p className="mt-2 text-sm text-muted">{aceStatus}</p> : null}
              <SkillReward />
              <ScoreAd strokes={round.strokes} par={hole.par} />
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {aceReplay && !sceneError ? (
                  <button type="button" onClick={() => setShowReplay(true)} className="rounded-full border border-neon px-5 py-2 font-semibold text-neon">Watch replay</button>
                ) : null}
                <RoundActions strokes={round.strokes} replay={restart} />
              </div>
            </div>
          ) : null}
        </div>

        {!fs.active ? <><CourseAdLinks />{actions}</> : null}
      </div>

      <FullscreenGame fs={fs} finished={round.finished} message={convertDistanceText(message, unit)} />
      {showReplay && aceReplay ? <AceReplay replay={aceReplay} onClose={() => setShowReplay(false)} /> : null}
    </PlayerSkillsContext.Provider>
  );
}
