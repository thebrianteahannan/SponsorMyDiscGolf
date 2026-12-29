import { DISCS, flightFor, flightLabel } from "@/lib/game/physics";
import type { ThrowGuide } from "@/lib/game/lineUp";
import { recommendationTitle } from "@/lib/game/recommendDisc";
import type { ThrowHandler } from "@/lib/game/shortGame";
import { DEFAULT_POWER, LINE_KINDS, inferLine, lineShape, recommendFittingDisc, rollerShape, type LineKind, type ThrowPick } from "@/lib/game/throwPlan";
import { powerPercent } from "@/lib/game/flightScale";
import { canChoosePutt } from "@/lib/game/upshots";
import { createQuickThrow } from "./quickThrow";

type Step = "style" | "lineType" | "disc" | "hyzer" | "nose" | "power" | "line" | "ready" | "putt" | "close";
type LongPutt = "long" | "jump" | "step";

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
  let step: Step = "style";
  let previous: ThrowGuide | null = null;
  let lastKey = "";
  let newTurn = false;
  let throwPromptAt = 0;
  let pick: ThrowPick = "backhand";
  let line: LineKind = "flat";
  let puttStance: "stagger" | "straddle" | "turbo" = "stagger";
  let puttRelease: "push" | "spin" = "push";
  let putting = false;
  let longPutt: LongPutt | null = null;

  const quick = createQuickThrow(close, throwDisc, menu, unavailable);
  menu.addEventListener("smdg:guided-action", (e) => { render(); [...root.querySelectorAll("button")].find((b) => b.firstChild?.textContent === (e as CustomEvent<string>).detail)?.click(); });

  function sequence(): Step[] {
    if (step === "putt" || putting) return ["putt", "ready"];
    const drive: Step[] = pick === "roller" ? ["style", "disc", "hyzer", "nose", "power", "line", "ready"] : ["style", "lineType", "disc", "hyzer", "nose", "power", "line", "ready"];
    if (!handler?.guide || !canChoosePutt(handler.guide.remaining)) return drive;
    return longPutt ? ["close", "ready"] : ["close", ...drive];
  }

  function setStep(next: Step) {
    step = next;
    if (next !== "ready") throwPromptAt = 0;
    lastKey = "";
    render();
  }

  function sync(next: ThrowHandler | null) {
    handler = next;
    const guide = next?.guide;
    if (!guide) { quick.sync(next); return; }
    const s = guide.settings;
    if (!previous || previous.lie !== guide.lie || previous.wind !== guide.wind) {
      newTurn = previous !== null;
      pick = s.throwType === "roller" ? "roller" : s.style === "forehand" ? "forehand" : "backhand";
      line = inferLine(s);
      puttStance = "stagger";
      puttRelease = s.puttingRelease ?? "push";
      throwPromptAt = 0;
      putting = guide.remaining <= 10;
      longPutt = null;
      step = putting ? "putt" : canChoosePutt(guide.remaining) ? "close" : "style";
      if (!s.needsDisc && s.linedUp) step = "ready";
    } else if (step === "disc" && previous.settings.needsDisc && !s.needsDisc) {
      step = "hyzer";
    } else if (step === "ready" && !s.linedUp) {
      step = "line";
    } else if (step === "ready" && s.linedUp && s !== previous.settings) {
      const changed = (["aim", "launch", "hyzer", "nose", "velocity"] as const).some((key) => s[key] !== previous!.settings[key]);
      if (changed) throwPromptAt = Date.now() + 1500;
    }
    if (quick.sync(next)) { step = "ready"; throwPromptAt = 0; }
    previous = guide;
  }

  function button(label: string, action: () => void, options: { span?: string; primary?: boolean; active?: boolean; detail?: string } = {}) {
    const b = document.createElement("button");
    b.type = "button";
    const tone = options.primary ? "border-neon bg-neon text-desk hover:brightness-110" : options.active ? "border-neon bg-neon/15 text-neon" : "border-line text-ink hover:border-neon hover:text-neon";
    b.className = `${options.span ?? "col-span-6"} cursor-pointer rounded-lg border px-2 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-neon ${tone}`;
    b.textContent = label;
    if (options.active !== undefined) b.setAttribute("aria-pressed", String(options.active));
    if (options.detail) {
      const detail = document.createElement("span");
      detail.className = "mt-0.5 block text-[11px] font-normal opacity-80";
      detail.textContent = options.detail;
      b.appendChild(detail);
    }
    b.addEventListener("click", () => { if (!unavailable()) action(); });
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

  function applyPick(next: ThrowPick) {
    pick = next;
    const g = handler?.guide;
    if (!g) return;
    if (next === "roller") g.change({ ...rollerShape(), linedUp: false });
    else g.change({ style: next, throwType: undefined, linedUp: false });
  }

  function applyLine(next: LineKind) {
    line = next;
    handler?.guide?.change({ ...lineShape(next), style: pick === "forehand" ? "forehand" : "backhand", linedUp: false });
  }

  function chooseDisc() {
    const g = handler?.guide;
    const h = handler;
    if (!g || !h?.skill) return;
    const rec = recommendFittingDisc(g.hole, g.lie, g.settings, g.wind, h.skill, pick, line);
    g.change({ discId: rec.discId, stability: rec.stability, needsDisc: false });
  }

  function lineUp() {
    handler?.lineUp?.("recommended");
  }

  function render() {
    const h = handler;
    const g = h?.guide;
    root.hidden = !g;
    if (!h || !g) return;
    for (const child of Array.from(menu.children)) if (child !== root) (child as HTMLElement).hidden = true;
    const s = g.settings;
    const key = JSON.stringify([step, pick, line, s.discId, s.stability, s.needsDisc, s.style, s.throwType, s.hyzer, s.nose, s.velocity, s.linedUp, g.remaining, puttStance, puttRelease, longPutt]);
    if (key === lastKey) return;
    lastKey = key;
    root.replaceChildren();

    const steps = sequence();
    const index = Math.max(0, steps.indexOf(step));
    text(`Step ${index + 1} of ${steps.length}`, "text-[11px] font-semibold uppercase tracking-wide text-neon");
    const titles: Record<Step, string> = {
      style: "How do you want to throw?",
      lineType: "What line do you want?",
      disc: "Choose a disc that fits",
      hyzer: "Set hyzer or anhyzer",
      nose: "Set the nose angle",
      power: "Set the power",
      line: "Set the line",
      ready: h.putting || longPutt ? "Ready to putt" : "Ready to throw",
      putt: "Choose your putting style",
      close: "Do you want to putt?",
    };
    text(titles[step], "mb-1 text-sm font-bold").setAttribute?.("aria-live", "polite");

    if (step === "putt") {
      for (const [value, label] of [["stagger", "Stagger"], ["straddle", "Straddle"], ["turbo", "Turbo"]] as const) {
        button(label, () => { puttStance = value; lastKey = ""; render(); }, { span: "col-span-2", active: puttStance === value });
      }
      for (const [value, label] of [["push", "Push putt"], ["spin", "Spin putt"]] as const) {
        button(label, () => { puttRelease = value; lastKey = ""; render(); }, { span: "col-span-3", active: puttRelease === value });
      }
      button("Next", () => { putting = true; g.preparePutt(puttStance, puttRelease); setStep("ready"); open(); }, { primary: true });
      quick.add(root, unavailable);
      return;
    }

    if (step === "close") {
      for (const [value, label] of [["long", "Long putt"], ["jump", "Jump putt"], ["step", "Step putt"]] as const) {
        button(label, () => { longPutt = value; g.prepareLongPutt(value); setStep("ready"); open(); }, { span: "col-span-2" });
      }
      button("Throw instead", () => { longPutt = null; setStep("style"); }, { span: "col-span-6" });
      quick.add(root, unavailable);
      return;
    }

    if (step === "style") {
      for (const option of [["backhand", "Backhand"], ["forehand", "Forehand"], ["roller", "Roller"]] as const) {
        button(option[1], () => { applyPick(option[0]); setStep(option[0] === "roller" ? "disc" : "lineType"); }, { active: pick === option[0], detail: option[0] === "backhand" ? "Default" : undefined });
      }
    } else if (step === "lineType") {
      for (const option of LINE_KINDS) {
        button(option.label, () => { applyLine(option.value); setStep("disc"); }, { span: option.value === "spike" ? "col-span-6" : "col-span-3", active: line === option.value, detail: option.value === "flat" ? "Default" : option.detail });
      }
    } else if (step === "disc") {
      const rec = h.skill ? recommendFittingDisc(g.hole, g.lie, s, g.wind, h.skill, pick, line) : null;
      button("Select a disc", () => root.dispatchEvent(new CustomEvent("smdg:open-disc-bag", { bubbles: true })), { primary: true });
      if (rec) button("Use recommended disc", () => { g.change({ discId: rec.discId, stability: rec.stability, needsDisc: false }); setStep("hyzer"); }, { detail: recommendationTitle(rec) });
      if (!s.needsDisc) {
        const disc = DISCS.find((d) => d.id === s.discId) ?? DISCS[0];
        text(`${disc.type} · ${s.stability} · ${flightLabel(flightFor(disc, s.stability))}`, "text-xs text-muted");
      }
    } else if (step === "hyzer") {
      text("Drag the left and right arrows beside the disc, or leave the default.", "text-xs text-muted");
      text(s.hyzer === 0 ? "Flat" : s.hyzer < 0 ? `Hyzer ${-s.hyzer}°` : `Anhyzer ${s.hyzer}°`, "text-sm font-semibold");
    } else if (step === "nose") {
      text("Drag the up and down arrows beside the disc, or leave the default.", "text-xs text-muted");
      text(`Nose ${s.nose}°`, "text-sm font-semibold");
    } else if (step === "power") {
      text(`Default ${powerPercent(DEFAULT_POWER)}%. Change it only if you want.`, "text-xs text-muted");
      for (const power of [50, 75, 100]) {
        button(`${power}%`, () => g.change({ velocity: power * 0.75, linedUp: false }), { span: "col-span-2", active: powerPercent(s.velocity) === power });
      }
      text(`Now ${powerPercent(s.velocity)}%`, "text-sm font-semibold");
    } else if (step === "line") {
      text("Drag the line to move it, or use the recommended line.", "text-xs text-muted");
      button("Use recommended line", () => { lineUp(); setStep("ready"); close(); }, { primary: true });
    } else if (step === "ready") {
      text("Adjust anything you want, then throw.", "text-xs text-muted");
      button(h.putting || longPutt ? "Putt" : "Throw", throwDisc, { primary: true });
      button("Change line", () => setStep("line"));
    }

    if (step !== "ready") quick.add(root, unavailable);
    if (step !== "style" || sequence()[0] === "close") {
      button("Back", () => {
        const steps = sequence();
        setStep(steps[Math.max(0, steps.indexOf(step) - 1)] ?? "close");
      }, { span: step === "ready" || step === "style" ? "col-span-6" : "col-span-3" });
    }
    if (step !== "ready" && step !== "line") {
      button("Next", () => {
        if (step === "style") { applyPick(pick); setStep(pick === "roller" ? "disc" : "lineType"); }
        else if (step === "lineType") { applyLine(line); setStep("disc"); }
        else if (step === "disc") { if (s.needsDisc) chooseDisc(); setStep("hyzer"); }
        else if (step === "hyzer") setStep("nose");
        else if (step === "nose") setStep("power");
        else if (step === "power") { if (s.velocity === DEFAULT_POWER || !s.throwType) g.change({ velocity: s.velocity || DEFAULT_POWER }); setStep("line"); }
      }, { span: "col-span-3", primary: true });
    }
    if (step === "line") {
      button("Next", () => { if (!g.settings.linedUp) lineUp(); setStep("ready"); close(); }, { span: "col-span-3", primary: true });
    }
  }

  return {
    sync,
    render,
    ready: () => step === "ready",
    changeLine: () => setStep("line"),
    throwPromptDue(blocked: boolean) {
      if (!throwPromptAt) return false;
      if (step !== "ready" || !handler?.linedUp) { if (step !== "ready") throwPromptAt = 0; return false; }
      if (blocked) { throwPromptAt = Math.max(throwPromptAt, Date.now() + 500); return false; }
      if (Date.now() < throwPromptAt) return false;
      throwPromptAt = 0;
      return true;
    },
    cancelThrowPrompt() { throwPromptAt = 0; },
    takeNewTurn() { const value = newTurn; newTurn = false; return value; },
  };
}
