"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { getCurrentUser } from "@/lib/storage";
import { getGameReturn } from "./gameReturn";
import { securityRequest } from "@/lib/securityClient";
import {
  BASE_SKILL, SKILL_LEVELS, activeSkill, baseSkill, discMaxDistance, applyProgress, emptyProgress, holeReward,
  ownsPlayer, parseProgress, type GameProgress, type PlayerSkill, type ProgressAction,
} from "@/lib/game/skills";
import { executeSkillThrow, limitThrow, mistakeChance, puttingChance } from "@/lib/game/skillThrows";
import { powerLoss } from "@/lib/game/flightScale";
import { basketOf, distance, headingTo, type Hole, type Point } from "@/lib/game/holes";
import { DISCS, type ThrowSettings, type Wind } from "@/lib/game/physics";
import { isPutting } from "@/lib/game/puttingFlight";
import { formatFeet, useDistanceUnit } from "@/lib/game/units";
import StatBalanceEditor from "./StatBalanceEditor";

const GUEST = "smdg-game-skills-guest";

type State = {
  userId: string | null;
  own: PlayerSkill | null;
  progress: GameProgress;
  loading: boolean;
};

function readGuest(): GameProgress {
  try {
    return parseProgress(JSON.parse(window.localStorage.getItem(GUEST) ?? "null"));
  } catch {
    return emptyProgress();
  }
}

export function usePlayerSkills(hole: Hole, lie: Point, settings: ThrowSettings, wind: Wind) {
  const [state, setState] = useState<State>({ userId: null, own: null, progress: emptyProgress(), loading: true });
  const stateRef = useRef(state);
  const [error, setError] = useState("");
  const [reward, setReward] = useState("");
  const [pending, setPending] = useState(0);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const update = useCallback((next: State) => {
    stateRef.current = next;
    setState(next);
  }, []);

  useEffect(() => {
    let active = true;
    let previous: string | undefined;
    const returned = getGameReturn();
    const load = () => {
      let id: string | null = null;
      try {
        id = getCurrentUser()?.id ?? null;
      } catch {
        // Guests can still play.
      }
      if ((id ?? "") === previous) return;
      previous = id ?? "";
      setError("");
      setReward("");
      if (!id) {
        update({ userId: null, own: null, progress: readGuest(), loading: false });
        return;
      }
      update({ userId: id, own: null, progress: emptyProgress(), loading: true });
      void securityRequest<{ own: PlayerSkill | null; progress: GameProgress }>("/api/game/skills")
        .then(async (data) => {
          let progress = parseProgress(data.progress);
          if (returned?.selectSelf && active && previous === id) {
            if (data.own && progress.selected !== "own") {
              const saved = await securityRequest<{ progress: GameProgress }>("/api/game/skills", {
                userId: id,
                change: { action: "select", player: "own" },
              });
              progress = parseProgress(saved.progress);
            }
          }
          if (active && previous === id) {
            if (returned) returned.selectSelf = false;
            update({ userId: id, own: data.own, progress, loading: false });
          }
        })
        .catch(() => {
          if (active && previous === id) {
            update({ userId: id, own: null, progress: emptyProgress(), loading: false });
            setError("Could not load your player skills. Reload the page to try again.");
          }
        });
    };
    void Promise.resolve().then(() => { if (active) load(); });
    window.addEventListener("focus", load);
    window.addEventListener("storage", load);
    window.addEventListener("smdg-user", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
      window.removeEventListener("storage", load);
      window.removeEventListener("smdg-user", load);
    };
  }, [update]);

  const act = useCallback((change: ProgressAction) => {
    const userId = stateRef.current.userId;
    setPending((n) => n + 1);
    const run = async () => {
      try {
        if (stateRef.current.userId !== userId) return;
        let progress: GameProgress;
        if (!userId) {
          progress = applyProgress(stateRef.current.progress, change);
          try {
            window.localStorage.setItem(GUEST, JSON.stringify(progress));
          } catch {
            // Keep progress for this session if storage is unavailable.
          }
        } else {
          const data = await securityRequest<{ progress: GameProgress }>("/api/game/skills", { userId, change });
          progress = parseProgress(data.progress);
        }
        if (stateRef.current.userId === userId) update({ ...stateRef.current, progress });
        setError("");
        if (change.action === "complete") setReward(`You earned ${holeReward(change.strokes, change.par)} coins.`);
        if (change.action === "found") setReward("You earned 15 coins for returning a disc.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save your game progress.");
      } finally {
        setPending((n) => n - 1);
      }
    };
    queue.current = queue.current.then(run);
  }, [update]);

  const skill = useMemo(() => state.loading ? BASE_SKILL : activeSkill(state.progress, state.own), [state.loading, state.progress, state.own]);
  const preview = useMemo(() => limitThrow(hole, lie, settings, wind, skill), [hole, lie, settings, wind, skill]);

  const complete = useCallback((strokes: number) => {
    setReward("");
    act({ action: "complete", id: crypto.randomUUID(), strokes, par: hole.par });
  }, [act, hole.par]);

  return {
    ...state, skill, preview, error, reward, busy: pending > 0, act, complete, stateRef,
    hole, lie, settings, wind,
    execute: () => executeSkillThrow(hole, lie, settings, wind, skill, preview),
  };
}

type Skills = ReturnType<typeof usePlayerSkills>;
export const PlayerSkillsContext = createContext<Skills | null>(null);

export function PlayerSkillsPanel() {
  const game = useContext(PlayerSkillsContext);
  const unit = useDistanceUnit();
  if (!game) return null;
  const { skill, own, progress, loading, busy, act } = game;
  const d = distance(game.lie, basketOf(game.hole));
  const disc = DISCS.find((item) => item.id === game.settings.discId) ?? DISCS[0];
  const putting = isPutting(d, game.settings, disc.type);
  const aimError = Math.atan2(
    Math.sin(game.settings.aim * Math.PI / 180 - headingTo(game.lie, basketOf(game.hole))),
    Math.cos(game.settings.aim * Math.PI / 180 - headingTo(game.lie, basketOf(game.hole))),
  );
  const puttChance = putting ? Math.round(puttingChance(game.hole, game.lie, game.settings, game.wind, skill, aimError) * 100) : 0;

  return (
    <details className="rounded-lg border border-line bg-desk/95 p-2">
      <summary className="cursor-pointer font-display text-base">
        Player skills · {loading ? "Loading…" : skill.name}
      </summary>
      {!loading ? (
        <div className="mt-3 space-y-3 text-sm">
          <p className="text-xs text-muted">
            {skill.id === "own"
              ? `Based on your PDGA rating of ${skill.rating} and tournament stats.`
              : skill.id === "base"
                ? "Base-level player. Finish holes to earn coins and unlock better players."
                : `Unlocked player · ${skill.rating} rated`}
          </p>
          <dl className="grid grid-cols-3 gap-2 text-center">
            {[
              ["Max drive", formatFeet(skill.maxDrive, unit)],
              ["C1 putts", `${skill.c1}%`],
              ["C2 putts", `${skill.c2}%`],
              ["Accuracy", `${skill.accuracy}`],
              ["Consistency", `${skill.consistency}`],
              ["Coins", `${progress.coins}`],
            ].map(([label, value]) => (
              <div key={label} className="rounded bg-card p-2">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="font-sport font-semibold text-neon">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted">
            {putting && d <= 20
              ? `Your chance of making this putt is ${puttChance}%. Aim, disc choice, and wind also affect the result.`
              : `Chance of a major mistake on this throw: ${Math.round((mistakeChance(game.hole, game.lie, game.settings, game.wind, skill) + (1 - mistakeChance(game.hole, game.lie, game.settings, game.wind, skill)) * 0.55 * powerLoss(game.settings.velocity)) * 100)}%.`}
            {game.preview.limited ? ` This throw is limited to ${formatFeet(game.preview.settings.flightScale !== undefined ? discMaxDistance(skill, disc.id) : skill.maxDrive, unit)}.` : ""}
          </p>
          <StatBalanceEditor key={`${game.userId}|${skill.id}`} base={baseSkill(progress, own)} saved={progress.balance?.[skill.id]} busy={busy} onSave={(balance) => act({ action: "balance", player: skill.id, balance })} />
          <details>
            <summary className="cursor-pointer font-semibold text-neon">Choose, earn, or buy players</summary>
            <div className="mt-2 space-y-2">
              <p className="text-xs text-muted">
                Earn 20 coins for finishing a hole, plus 10 for par or better and 10 more for birdie or better. An ace adds 20.
                Holes completed: {progress.completed}.
                {!game.userId ? " Guest progress is saved in this browser." : ""}
              </p>
              {own ? (
                <div className="flex items-center justify-between gap-2 rounded border border-line p-2">
                  <span>My avatar · PDGA {own.rating}</span>
                  <button type="button" disabled={busy || skill.id === "own"} onClick={() => act({ action: "select", player: "own" })} className="rounded border border-line px-2 py-1 text-xs disabled:opacity-50">
                    {skill.id === "own" ? "Playing" : "Play"}
                  </button>
                </div>
              ) : null}
              {SKILL_LEVELS.map((level) => {
                const owned = ownsPlayer(progress, level.id);
                const selected = skill.id === level.id;
                return (
                  <div key={level.id} className={`rounded border p-2 ${selected ? "border-neon" : "border-line"}`}>
                    <div className="font-semibold">{level.name}{level.id === "base" ? "" : ` · ${level.rating}`}</div>
                    <div className="text-xs text-muted">
                      {formatFeet(level.maxDrive, unit)} · C1 {level.c1}% · C2 {level.c2}% · Accuracy {level.accuracy} · Consistency {level.consistency}
                    </div>
                    {!owned ? <div className="mt-1 text-xs text-muted">Free after completing {level.holes} holes</div> : null}
                    <div className="mt-2 flex gap-2">
                      {owned ? (
                        <button type="button" disabled={busy || selected} onClick={() => act({ action: "select", player: level.id })} className="rounded border border-line px-2 py-1 text-xs disabled:opacity-50">
                          {selected ? "Playing" : "Play"}
                        </button>
                      ) : (
                        <button type="button" disabled={busy || progress.coins < level.price} onClick={() => act({ action: "buy", player: level.id })} className="rounded bg-neon px-2 py-1 text-xs font-semibold text-desk disabled:opacity-50">
                          Buy for {level.price} coins
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        </div>
      ) : null}
      {game.error ? <p role="alert" className="mt-2 text-xs text-[#ff8f8f]">{game.error}</p> : null}
    </details>
  );
}

export function SkillReward() {
  const game = useContext(PlayerSkillsContext);
  return game?.reward ? <p className="mt-2 text-sm text-neon">{game.reward}</p> : null;
}
