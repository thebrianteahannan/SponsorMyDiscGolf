import type { ThrowHandler } from "@/lib/game/shortGame";
import type { ThrowSettings } from "@/lib/game/physics";
import type { Point } from "@/lib/game/holes";

export function createQuickThrow(close: () => void, throwDisc: () => void, menu?: HTMLElement, unavailable?: () => boolean) {
  let handler: ThrowHandler | null = null;
  let pending: { lie: Point; settings: ThrowSettings } | null = null;

  function run() {
    if (pending || unavailable?.()) return;
    const guide = handler?.guide;
    if (!guide) return;
    const settings = guide.quickThrow();
    pending = { lie: guide.lie, settings };
    close();
  }
  menu?.addEventListener("smdg:quick-throw", run);

  function sync(next: ThrowHandler | null) {
    handler = next;
    if (!pending) return false;
    const guide = next?.guide;
    if (!guide || guide.lie !== pending.lie) {
      pending = null;
      return false;
    }
    const expected = pending.settings;
    const current = guide.settings;
    const keys = ["discId", "stability", "style", "throwType", "puttType", "aim", "launch", "hyzer", "nose", "velocity", "spin", "needsDisc", "linedUp"] as const;
    if (!keys.every((key) => current[key] === expected[key])) return false;
    pending = null;
    const lie = guide.lie;
    window.setTimeout(() => {
      if (handler?.guide?.lie === lie && keys.every((key) => handler?.guide?.settings[key] === expected[key])) throwDisc();
    }, 0);
    return true;
  }

  function add(root: HTMLElement, unavailable: () => boolean) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "col-span-6 mt-1 cursor-pointer rounded-lg border border-neon px-2 py-2 text-xs font-semibold text-ink hover:bg-neon/15 focus-visible:outline-2 focus-visible:outline-neon";
    b.textContent = handler?.guide && handler.guide.remaining <= 10 ? "Quick putt" : "Quick throw";
    const detail = document.createElement("span");
    detail.className = "mt-0.5 block text-[11px] font-normal text-muted";
    detail.textContent = "Keep your choices and use defaults for the rest";
    b.appendChild(detail);
    b.addEventListener("click", () => {
      if (unavailable()) return;
      run();
    });
    root.appendChild(b);
  }

  return { sync, add };
}
