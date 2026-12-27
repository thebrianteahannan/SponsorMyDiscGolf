import { FT } from "@/lib/game/holes";
import { DISCS, flightFor, flightLabel } from "@/lib/game/physics";
import type { ThrowGuide } from "@/lib/game/lineUp";
import { recommendationTitle, type DiscRecommendation } from "@/lib/game/recommendDisc";
import { SHORT_GAME, THROW_TYPES, type ThrowHandler, type ThrowType } from "@/lib/game/shortGame";
import { formatDistance, getDistanceUnit } from "@/lib/game/units";

type Step = "disc" | "recommended" | "type" | "putt" | "line" | "ready";

export function createGuidedThrowMenu({
  menu, unavailable, close, throwDisc,
}: {
  menu: HTMLElement;
  unavailable: () => boolean;
  close: () => void;
  throwDisc: () => void;
}) {
  const root = document.createElement("div");
  root.className = "col-span-6 grid grid-cols-6 gap-1 p-1 text-ink";
  root.hidden = true;
  menu.appendChild(root);

  let handler: ThrowHandler | null = null;
  let step: Step = "disc";
  let previous: ThrowGuide | null = null;
  let recommendation: DiscRecommendation | null = null;
  let internalDiscChange = false;
  let lastKey = "";
  let newTurn = false;
  let chosenType: ThrowType = "air";
  let throwPromptAt = 0;
  let awaitingLineUp = false;

  function scheduleThrow(delay: number) {
    throwPromptAt = Date.now() + delay;
  }

  function setStep(next: Step) {
    step = next;
    if (next !== "ready") {
      throwPromptAt = 0;
      awaitingLineUp = false;
    }
    render();
  }

  function sync(next: ThrowHandler | null) {
    handler = next;
    const guide = next?.guide;
    if (!guide) return;
    const s = guide.settings;
    if (!previous || previous.lie !== guide.lie || previous.wind !== guide.wind) {
      newTurn = previous !== null;
      step = "disc";
      recommendation = null;
      internalDiscChange = false;
      throwPromptAt = 0;
      awaitingLineUp = false;
      if (!s.needsDisc) step = s.linedUp ? "ready" : "type";
    } else {
      const old = previous.settings;
      if (s.needsDisc) {
        step = "disc";
      } else if (old.needsDisc) {
        step = recommendation && recommendation.discId === s.discId && recommendation.stability === s.stability && step === "recommended"
          ? "recommended"
          : "type";
      } else if (s.discId !== old.discId || s.stability !== old.stability) {
        if (!internalDiscChange) {
          step = "type";
          recommendation = null;
        }
      }
      if (s !== old) internalDiscChange = false;
      if (step === "line" && s.linedUp && !old.linedUp) step = "ready";
      if (step === "ready" && !s.linedUp) step = "line";
      if (s !== old && awaitingLineUp) {
        awaitingLineUp = false;
      } else if (s !== old && step === "ready" && s.linedUp) {
        const lineChanged = (["aim", "launch", "hyzer", "nose", "velocity", "spin", "straddle", "puttingStance", "puttingRelease"] as const)
          .some((key) => s[key] !== old[key]);
        if (lineChanged) scheduleThrow(1500);
      }
      if (step !== "ready") throwPromptAt = 0;
    }
    previous = guide;
  }

  function button(
    label: string,
    action: () => void,
    options: { span?: string; primary?: boolean; active?: boolean; detail?: string } = {},
  ) {
    const b = document.createElement("button");
    b.type = "button";
    const tone = options.primary
      ? "border-neon bg-neon text-desk hover:brightness-110"
      : options.active
        ? "border-neon bg-neon/15 text-neon"
        : "border-line text-ink hover:border-neon hover:text-neon";
    b.className = `${options.span ?? "col-span-6"} cursor-pointer rounded-lg border px-2 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-neon ${tone}`;
    b.textContent = label;
    if (options.active !== undefined) b.setAttribute("aria-pressed", String(options.active));
    if (options.detail) {
      const detail = document.createElement("span");
      detail.className = "mt-0.5 block text-[11px] font-normal opacity-80";
      detail.textContent = options.detail;
      b.appendChild(detail);
    }
    b.addEventListener("click", () => {
      if (unavailable()) return;
      action();
    });
    root.appendChild(b);
    return b;
  }

  function text(content: string, className: string) {
    const p = document.createElement("p");
    p.className = `col-span-6 ${className}`;
    p.textContent = content;
    root.appendChild(p);
    return p;
  }

  function openBag() {
    root.dispatchEvent(new CustomEvent("smdg:open-disc-bag", { bubbles: true }));
  }

  function chooseType(type: ThrowType) {
    const h = handler;
    const g = h?.guide;
    if (!h || !g) return;
    const s = g.settings;
    chosenType = type;
    if (s.puttType && s.throwType === type) {
      g.change({
        puttType: undefined,
        throwType: type,
        launch: type === "roller" ? -8 : type === "skip" ? 2 : 8,
        hyzer: type === "roller" ? 40 : type === "skip" ? -10 : -5,
        nose: type === "air" ? 2 : 0,
        linedUp: false,
      });
    } else {
      h.selectType?.(type);
    }
    setStep(g.remaining <= 60 ? "putt" : "line");
  }

  function render() {
    const h = handler;
    const g = h?.guide;
    root.hidden = !g;
    if (!h || !g) return;
    for (const child of Array.from(menu.children)) {
      if (child !== root) (child as HTMLElement).hidden = true;
    }
    const s = g.settings;
    const key = JSON.stringify([
      step, s.discId, s.stability, s.needsDisc, s.style, s.throwType, s.puttType,
      s.puttingStance, s.puttingRelease, s.dye?.base, g.remaining, h.putting, getDistanceUnit(),
    ]);
    if (key === lastKey) return;
    lastKey = key;
    root.replaceChildren();

    const closeToBasket = g.remaining <= 60;
    const sequence: Step[] = ["disc", "type", ...(closeToBasket ? ["putt" as const] : []), "line", "ready"];
    const index = sequence.indexOf(step === "recommended" ? "disc" : step);
    text(`Step ${index + 1} of ${sequence.length}`, "text-[11px] font-semibold uppercase tracking-wide text-neon");

    const titles: Record<Step, string> = {
      disc: "Choose your disc",
      recommended: "Recommended disc",
      type: "How do you want to throw?",
      putt: "You're close to the basket. Would you like to putt?",
      line: "How do you want to line up?",
      ready: h.putting ? "Ready to putt" : "Ready to throw",
    };
    const title = text(titles[step], "mb-1 text-sm font-bold");
    title.setAttribute("aria-live", "polite");

    const disc = DISCS.find((d) => d.id === s.discId) ?? DISCS[0];

    if (step === "disc") {
      button("Select a disc", openBag, { primary: true });
      button("Choose recommended disc", () => {
        recommendation = g.recommend();
        step = "recommended";
        g.change({ discId: recommendation.discId, stability: recommendation.stability, needsDisc: false });
        lastKey = "";
        render();
      }, { detail: "Based on distance, wind, obstacles, and your skill" });
      return;
    }

    if (step === "recommended" && recommendation) {
      text(recommendationTitle(recommendation), "text-sm font-semibold capitalize text-neon");
      text(recommendation.reason(), "mb-1 text-xs leading-relaxed text-ink");
      button("Continue", () => setStep("type"), { primary: true });
      button("Choose a different disc", () => {
        recommendation = null;
        step = "disc";
        g.change({ needsDisc: true, linedUp: false });
        lastKey = "";
        render();
      });
      return;
    }

    const summary = button(`${disc.type} · ${s.stability} · ${flightLabel(flightFor(disc, s.stability))}`, () => openBag());
    summary.setAttribute("aria-label", "Change selected disc");
    summary.title = "Open disc bag to change disc";
    summary.className = "col-span-6 mb-1 flex cursor-pointer items-center gap-2 rounded-lg border border-line px-2 py-1.5 text-left text-xs text-ink hover:border-neon";
    const swatch = document.createElement("span");
    swatch.className = "h-4 w-4 shrink-0 rounded-full border border-black/20";
    swatch.style.backgroundColor = s.dye?.base ?? disc.color;
    const name = document.createElement("span");
    name.className = "min-w-0 flex-1";
    name.textContent = summary.textContent;
    const change = document.createElement("span");
    change.className = "font-semibold text-neon";
    change.textContent = "Change";
    summary.replaceChildren(swatch, name, change);

    const throwLabel = THROW_TYPES.find((t) => t.value === (h.throwType ?? "air"))?.label ?? "Air throw";

    if (step === "type") {
      for (const style of ["backhand", "forehand"] as const) {
        button(style === "backhand" ? "Backhand" : "Forehand", () => h.selectStyle?.(style), {
          span: "col-span-3", active: s.style === style,
        });
      }
      const details: Record<ThrowType, string> = {
        air: "Fly through the air",
        roller: "Roll along the ground",
        skip: "Skip off the ground",
      };
      for (const option of THROW_TYPES) {
        button(option.label, () => chooseType(option.value), { detail: details[option.value] });
      }
    } else if (step === "putt") {
      text(`${formatDistance(g.remaining)} to the basket`, "text-xs text-muted");
      if (h.select) {
        for (const option of SHORT_GAME) {
          button(option.label, () => {
            internalDiscChange = true;
            handler?.select?.(option.value);
            setStep("line");
          }, { span: "col-span-3", active: s.puttType === option.value });
        }
      } else {
        for (const release of ["push", "spin"] as const) {
          button(release === "push" ? "Push putt" : "Spin putt", () => {
            const suitable = disc.type === "Putter" || disc.type === "Approach";
            internalDiscChange = true;
            g.change({
              ...(suitable ? {} : { discId: "putter" }),
              puttType: undefined,
              throwType: "air",
              puttingRelease: release,
              style: "backhand",
              launch: g.remaining < 8 ? 0 : 3,
              hyzer: 0,
              nose: 2,
              velocity: Math.max(3, Math.min(36, Math.round(g.remaining / FT * 1.1))),
              linedUp: false,
            });
            setStep("line");
          }, { span: "col-span-3" });
        }
        button("Turbo putt", () => {
          const suitable = disc.type === "Putter" || disc.type === "Approach";
          internalDiscChange = true;
          g.change({
            ...(suitable ? {} : { discId: "putter" }),
            puttType: undefined,
            throwType: "air",
            puttingStance: "turbo",
            puttingRelease: "push",
            style: "backhand",
            launch: g.remaining < 8 ? 0 : 3,
            hyzer: 0,
            nose: 2,
            velocity: Math.max(3, Math.min(36, Math.round(g.remaining / FT * 1.1))),
            linedUp: false,
          });
          setStep("line");
        });
      }
      const continueLabel = THROW_TYPES.find((t) => t.value === chosenType)!.label;
      button(`Continue with ${continueLabel.toLowerCase()}`, () => {
        if (s.puttType) h.selectType?.(chosenType);
        setStep("line");
      });
    } else if (step === "line") {
      const putt = SHORT_GAME.find((p) => p.value === s.puttType);
      text(putt ? putt.label : h.putting ? "Putt" : throwLabel, "text-xs text-muted");
      for (const mode of ["manual", "recommended"] as const) {
        button(mode === "manual" ? "Line up manually" : "Recommend a line", () => {
          handler?.lineUp?.(mode);
          step = "ready";
          lastKey = "";
          awaitingLineUp = true;
          scheduleThrow(mode === "recommended" ? 500 : 1500);
          close();
        }, { primary: mode === "recommended" });
      }
    } else if (step === "ready") {
      text("Check your line and adjust it if needed, then release the disc.", "mb-1 text-xs text-muted");
      const release = button(h.putting ? "Putt" : "Throw", throwDisc, { primary: true });
      release.setAttribute("aria-label", h.putting ? "Putt disc" : "Throw disc");
      button("Change line", () => setStep("line"));
    }

    button("Back", () => {
      if (step === "type") {
        recommendation = null;
        step = "disc";
        g.change({ needsDisc: true, linedUp: false });
        lastKey = "";
        render();
      } else if (step === "putt") {
        setStep("type");
      } else if (step === "line") {
        setStep(closeToBasket ? "putt" : "type");
      } else if (step === "ready") {
        setStep("line");
      }
    });
  }

  return {
    sync,
    render,
    ready: () => step === "ready",
    throwPromptDue(blocked: boolean) {
      if (!throwPromptAt) return false;
      if (step !== "ready" || !handler?.linedUp) {
        if (step !== "ready") throwPromptAt = 0;
        return false;
      }
      if (blocked) {
        throwPromptAt = Math.max(throwPromptAt, Date.now() + 500);
        return false;
      }
      if (Date.now() < throwPromptAt) return false;
      throwPromptAt = 0;
      return true;
    },
    cancelThrowPrompt() {
      throwPromptAt = 0;
      awaitingLineUp = false;
    },
    takeNewTurn() {
      const value = newTurn;
      newTurn = false;
      return value;
    },
  };
}
