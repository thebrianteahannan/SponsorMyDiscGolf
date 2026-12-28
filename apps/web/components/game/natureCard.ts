import { BIRD_CLIPS } from "@/lib/game/birdClips";
import type { NatureEntry } from "@/lib/game/natureGuide";
import { setSoundOn, soundOn } from "./gameAudio";

export type NatureTab = "bird" | "tree";
export type NatureView = {
  tab: NatureTab; entry: NatureEntry | null; index: number; total: number;
  /** Tabs with something to show on this hole. */
  has: Record<NatureTab, boolean>;
  clip?: string;
};

type Actions = { close: () => void; step: (by: number) => void; tab: (tab: NatureTab) => void; play: (clip: string) => void };

/** Fact card shown while the camera is on a bird or tree. */
export function createNatureCard(parent: HTMLElement, actions: Actions) {
  const style = document.createElement("style");
  style.textContent = `
    [data-nature] > :not(canvas, style, [data-nature-card], [data-shot-clock], [data-game="menu-links"]) { visibility: hidden !important; }
    [data-nature-card] { right: 12px; top: 60px; width: 330px; max-height: calc(100% - 124px); }
    @media (max-width: 639px) {
      [data-nature-card] { left: 8px; right: 8px; top: auto; bottom: calc(8px + env(safe-area-inset-bottom, 0px)); width: auto; max-height: 52%; }
      [data-nature] > [data-game="menu-links"] { visibility: hidden !important; }
    }
  `;
  const card = document.createElement("section");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "Nature guide");
  card.setAttribute("data-nature-card", "");
  card.tabIndex = -1;
  card.hidden = true;
  card.className = "absolute z-[34] flex flex-col gap-2 overflow-y-auto overscroll-contain rounded-xl border border-line bg-desk/95 p-3 text-sm text-ink shadow-2xl outline-none [&[hidden]]:hidden";

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = "") => {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
  };
  const button = (text: string, className: string, click: () => void) => {
    const b = make("button", `cursor-pointer rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-ink hover:border-neon focus-visible:outline-2 focus-visible:outline-neon disabled:cursor-default disabled:opacity-40 ${className}`, text);
    b.type = "button";
    b.addEventListener("click", click);
    return b;
  };

  const top = make("div", "flex items-center gap-1.5");
  const tabs = { bird: button("Birds", "", () => actions.tab("bird")), tree: button("Trees", "", () => actions.tab("tree")) };
  const close = button("✕", "ml-auto", actions.close);
  close.setAttribute("aria-label", "Close nature guide");
  top.append(tabs.bird, tabs.tree, close);

  const body = make("div", "flex flex-col gap-2");
  body.setAttribute("aria-live", "polite");
  const nav = make("div", "flex items-center justify-between gap-2");
  const back = button("← Previous", "", () => actions.step(-1));
  const count = make("span", "text-xs text-muted");
  const next = button("Next →", "", () => actions.step(1));
  nav.append(back, count, next);
  const hint = make("p", "m-0 text-xs text-muted", "Tap any bird or tree on the course to look closer. Drag to look around it.");
  card.append(top, body, nav, hint);
  parent.append(style, card);

  let view: NatureView | null = null;
  const listen = button("", "self-start", () => {
    if (!view?.clip) return;
    if (!soundOn()) setSoundOn(true);
    actions.play(view.clip);
    label();
  });
  function label() { listen.textContent = soundOn() ? "🔊 Hear it again" : "🔇 Turn sound on and hear it"; }

  function row(title: string, text: string) {
    const p = make("p", "m-0 leading-snug");
    p.append(make("b", "text-neon", `${title} `), text);
    return p;
  }

  function credit(id: string) {
    const clip = BIRD_CLIPS[id];
    const p = make("p", "m-0 text-[11px] leading-snug text-muted");
    const link = (text: string, href: string) => {
      const a = make("a", "underline", text);
      a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer";
      return a;
    };
    p.append("Real recording by ", link(clip.by, clip.source), ", ", clip.licenseUrl ? link(clip.license, clip.licenseUrl) : clip.license.toLowerCase(), ", edited. ", link("All recordings", "/birds/credits.txt"));
    return p;
  }

  return {
    get shown() { return !card.hidden; },
    contains: (node: Node | null) => card.contains(node),
    size: () => ({ width: card.offsetWidth, height: card.offsetHeight }),
    show(nextView: NatureView) {
      view = nextView;
      const { entry, tab, clip } = nextView;
      body.replaceChildren();
      if (entry) {
        const title = make("div", "");
        title.append(make("h2", "m-0 font-display text-2xl leading-tight", entry.name), make("p", "m-0 text-xs italic text-muted", entry.latin));
        body.append(title);
        if (clip) { label(); body.append(listen); }
        body.append(row("How to spot it:", entry.look));
        if (entry.sound) body.append(row("Sound:", entry.sound));
        body.append(row("Did you know?", entry.fact));
        if (entry.local) body.append(row("Common around here:", `${entry.local}.`));
        if (clip) body.append(credit(clip));
      } else {
        body.append(make("p", "m-0", "Nothing to see on this hole right now. Birds stay away at night and in thunderstorms."));
      }
      for (const key of ["bird", "tree"] as const) {
        tabs[key].disabled = !nextView.has[key];
        tabs[key].setAttribute("aria-pressed", String(key === tab));
        tabs[key].style.borderColor = key === tab ? "var(--neon)" : "";
      }
      tabs.bird.title = nextView.has.bird ? "" : "No birds are out right now";
      nav.style.display = nextView.total > 1 ? "" : "none";
      count.textContent = `${nextView.index + 1} of ${nextView.total}`;
      card.scrollTop = 0;
      if (card.hidden) {
        card.hidden = false;
        parent.setAttribute("data-nature", "");
        card.focus({ preventScroll: true });
      }
    },
    hide() {
      card.hidden = true;
      parent.removeAttribute("data-nature");
    },
    dispose() {
      parent.removeAttribute("data-nature");
      card.remove();
      style.remove();
    },
  };
}
