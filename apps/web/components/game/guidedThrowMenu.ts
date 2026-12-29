import { FT } from "@/lib/game/holes";
import { DISCS, flightFor, flightLabel } from "@/lib/game/physics";
import type { ThrowGuide } from "@/lib/game/lineUp";
import { recommendationTitle, type DiscRecommendation } from "@/lib/game/recommendDisc";
import { SHORT_GAME, THROW_TYPES, type ThrowHandler, type ThrowType } from "@/lib/game/shortGame";
import { formatDistance, getDistanceUnit } from "@/lib/game/units";
import { createQuickThrow } from "./quickThrow";

type Step = "disc" | "type" | "putt" | "line" | "ready";

export function createGuidedThrowMenu({
  menu, unavailable, close, throwDisc, open,
}: {
  menu: HTMLElement;
  unavailable: () => boolean;
  close: () => void;
  throwDisc: () => void;
  open: () => void;
}) {
  const root = document.createElement("div");
  root.className = "col-span-6 grid grid-cols-6 gap-1 p-1 text-ink";
  root.hidden = true;
  menu.appendChild(root);

  let handler: ThrowHandler | null = null;
  let step: Step = "disc";
  let previous: ThrowGuide | null = null;
  let recommendation: DiscRecommendation | null = null;
  let preview: { lie: ThrowGuide["lie"]; wind: ThrowGuide["wind"]; skill: ThrowHandler["skill"]; value: DiscRecommendation } | null = null;
  let reasonExpanded = false;

  function recommendedDisc() {
    const h = handler!;
    const g = h.guide!;
    if (!preview || preview.lie !== g.lie || preview.wind !== g.wind || preview.skill !== h.skill) {
      preview = { lie: g.lie, wind: g.wind, skill: h.skill, value: g.recommend() };
    }
    return preview.value;
  }
  let internalDiscChange = false;
  let lastKey = "";
  let newTurn = false;
  let chosenType: ThrowType = "air";
  let throwPromptAt = 0;
  let awaitingLineUp = false;
  let puttingFlow = false;
  let otherDisc = false;
  let puttStance: "stagger" | "straddle" | "turbo" = "stagger";
  let puttRelease: "push" | "spin" = "push";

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

  const quick = createQuickThrow(close, throwDisc, menu, unavailable);
  menu.addEventListener("smdg:guided-action", (e) => { render(); [...root.querySelectorAll("button")].find((b) => b.firstChild?.textContent === (e as CustomEvent<string>).detail)?.click(); });
  function sync(next: ThrowHandler | null) {
    handler = next;
    const guide = next?.guide;
    if (!guide) { quick.sync(next); return; }
    const s = guide.settings;
    if (!previous || previous.lie !== guide.lie || previous.wind !== guide.wind) {
      newTurn = previous !== null;
      step = "disc";
      puttingFlow = false;
      otherDisc = false;
      puttStance = "stagger";
      puttRelease = s.puttingRelease ?? "push";
      recommendation = null;
      reasonExpanded = false;
      internalDiscChange = false;
      throwPromptAt = 0;
      awaitingLineUp = false;
      if (!s.needsDisc) step = s.linedUp ? "ready" : "type";
    } else {
      const old = previous.settings;
      if (s.needsDisc) {
        step = "disc";
      } else if (old.needsDisc) {
        step = puttingFlow ? "ready" : "type";
      } else if (s.discId !== old.discId || s.stability !== old.stability) {
        if (!internalDiscChange) {
          if (puttingFlow) otherDisc = true;
          puttingFlow = false;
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
    if (quick.sync(next)) { step = "ready"; throwPromptAt = 0; }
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
      s.puttingStance, s.puttingRelease, s.sandbag, s.dirt, s.dye?.base, g.remaining, h.putting, getDistanceUnit(),
      ...(step === "disc" ? [h.skill?.id, h.skill?.rating, h.skill?.maxDrive] : []),
    ]);
    if (key === lastKey) return;
    lastKey = key;
    root.replaceChildren();

    const closeToBasket = g.remaining <= 60;
    const directPutt = g.remaining <= 10 && !otherDisc && (step === "disc" || puttingFlow);
    const sequence: Step[] = directPutt || puttingFlow ? ["disc", "ready"] : ["disc", "type", ...(closeToBasket ? ["putt" as const] : []), "line", "ready"];
    const index = sequence.indexOf(step);
    text(`Step ${index + 1} of ${sequence.length}`, "text-[11px] font-semibold uppercase tracking-wide text-neon");

    const titles: Record<Step, string> = {
      disc: directPutt ? "Choose your putting style" : "Choose your disc",
      type: "How do you want to throw?",
      putt: "You're close to the basket. Would you like to putt?",
      line: "How do you want to line up?",
      ready: h.putting ? "Ready to putt" : "Ready to throw",
    };
    const title = text(titles[step], "mb-1 text-sm font-bold");
    title.setAttribute("aria-live", "polite");

    const disc = DISCS.find((d) => d.id === s.discId) ?? DISCS[0];
    const sandbag = () => {
      const span = g.onTee ? "col-span-3" : "col-span-6";
      const grip = (dirt: boolean) => root.dispatchEvent(new CustomEvent("smdg:use-sandbag", { bubbles: true, detail: dirt }));
      const bagUsed = Boolean(s.sandbag && !s.dirt), dirtUsed = Boolean(s.sandbag && s.dirt);
      button(bagUsed ? "Sand bag used ✓" : "Use sand bag", () => grip(false), { span, detail: bagUsed ? "Grip is ready for this throw" : "Dry your hands for a better grip" });
      if (g.onTee) button(dirtUsed ? "Dirt used ✓" : "Rub hands in dirt", () => grip(true), { span, detail: dirtUsed ? "Grip is ready for this throw" : "Use the mulch by the tee pad" });
    };

    if (step === "disc" && directPutt) {
      text("Stance", "text-xs text-muted");
      for (const [value, label] of [["stagger", "Stagger"], ["straddle", "Straddle"], ["turbo", "Turbo"]] as const) {
        button(label, () => {
          puttStance = value;
          lastKey = "";
          render();
        }, { span: "col-span-2", active: puttStance === value });
      }
      text("Release", "mt-1 text-xs text-muted");
      for (const [value, label] of [["push", "Push putt"], ["spin", "Spin putt"]] as const) {
        button(label, () => {
          puttRelease = value;
          lastKey = "";
          render();
        }, { span: "col-span-3", active: puttRelease === value });
      }
      button("Next", () => {
        puttingFlow = true;
        internalDiscChange = true;
        handler?.guide?.preparePutt(puttStance, puttRelease);
        step = "ready";
        lastKey = "";
        awaitingLineUp = true;
        throwPromptAt = 0;
        render();
        open();
      }, { primary: true });
      quick.add(root, unavailable);
      button("Choose a different disc", () => {
        puttingFlow = false;
        otherDisc = true;
        lastKey = "";
        render();
      });
      sandbag();
      return;
    }

    if (step === "disc") {
      button("Select a disc", openBag, { primary: true });
      const suggested = recommendedDisc();
      const recommendedButton = button("Choose recommended disc", () => {
        recommendation = recommendedDisc();
        step = "type";
        handler!.guide!.change({ discId: recommendation.discId, stability: recommendation.stability, needsDisc: false });
        lastKey = "";
        render();
      }, { detail: recommendationTitle(suggested) });
      recommendedButton.lastElementChild?.classList.add("capitalize", "text-neon");
      const details = document.createElement("details");
      details.className = "col-span-6 px-2 text-xs text-muted";
      details.open = reasonExpanded;
      const reasonSummary = document.createElement("summary");
      reasonSummary.className = "cursor-pointer py-1 focus-visible:outline-2 focus-visible:outline-neon";
      reasonSummary.textContent = "Why this disc?";
      const reason = document.createElement("p");
      reason.className = "pb-1 leading-relaxed text-ink";
      reason.textContent = suggested.reason();
      details.append(reasonSummary, reason);
      details.addEventListener("toggle", () => {
        if (details.isConnected) reasonExpanded = details.open;
      });
      root.appendChild(details);
      if (g.remaining > 10 && g.remaining <= 60 && h.select) for (const type of ["jump", "step"] as const) button(type === "jump" ? "Jump putt" : "Step putt", () => { puttingFlow = true; internalDiscChange = true; handler?.guide?.prepareLongPutt(type); step = "ready"; lastKey = ""; awaitingLineUp = true; throwPromptAt = 0; render(); open(); }, { span: "col-span-3" });
      quick.add(root, unavailable);
      sandbag();
      if (g.remaining <= 10 && otherDisc) {
        button("Back to putting styles", () => {
          otherDisc = false;
          lastKey = "";
          render();
        });
      }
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
      const recommended = g.recommendType();
      for (const option of THROW_TYPES) {
        const isRecommended = option.value === recommended.type;
        const choice = button(option.label, () => chooseType(option.value), {
          detail: isRecommended ? `Recommended · ${details[option.value]}` : details[option.value],
          active: isRecommended ? true : undefined,
        });
        if (isRecommended) {
          choice.removeAttribute("aria-pressed");
          choice.setAttribute("data-recommended-throw", "");
        }
      }
      text(recommended.reason, "px-1 py-0.5 text-[11px] leading-snug text-muted");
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
      if (!s.sandbag) sandbag();
    }

    if (step === "type" || step === "putt" || step === "line") quick.add(root, unavailable);
    const back = button("Back", () => {
      if (step === "type") {
        recommendation = null;
        step = "disc";
        g.change({ needsDisc: true, linedUp: false });
        lastKey = "";
        render();
        if (g.remaining > 10) window.setTimeout(openBag, 0);
      } else if (step === "putt") {
        setStep("type");
      } else if (step === "line") {
        setStep(closeToBasket ? "putt" : "type");
      } else if (step === "ready") {
        setStep("line");
      }
    });
    if (step === "type") {
      back.className = back.className.replace("col-span-6", "col-span-3");
      button("Next", () => chooseType(s.throwType ?? g.recommendType().type), {
        span: "col-span-3", primary: true,
      });
    }
    if (step === "line") {
      back.className = back.className.replace("col-span-6", "col-span-3");
      button("Next", () => {
        const current = handler?.guide?.settings;
        if (current?.linedUp) {
          step = "ready";
          lastKey = "";
          awaitingLineUp = false;
          scheduleThrow(0);
          close();
          return;
        }
        handler?.lineUp?.("recommended");
        step = "ready";
        lastKey = "";
        awaitingLineUp = true;
        scheduleThrow(500);
        close();
      }, { span: "col-span-3", primary: true });
    }
  }

  return {
    sync,
    render,
    ready: () => step === "ready",
    changeLine: () => {
      if (puttingFlow && handler?.guide) {
        puttingFlow = false;
        step = "disc";
        handler.guide.change({ needsDisc: true, linedUp: false });
        lastKey = "";
        render();
        return;
      }
      setStep("line");
    },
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
