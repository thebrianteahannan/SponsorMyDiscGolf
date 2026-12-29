"use client";

import { useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { FullscreenMenuContext } from "./FullscreenGame";
import styles from "./gamePopups.module.css";
import { RadioButton, SoundButton } from "./RadioPanel";
import { ShotClockToggle } from "./ShotClock";
import GlowToggle from "./GlowToggle";
import CompanionControls from "./CompanionControls";
import WildlifeAmount from "./WildlifeAmount";

export default function GamePopups({
  root, fullscreen, map, actions, ads,
}: {
  root: RefObject<HTMLDivElement | null>;
  fullscreen: boolean;
  map: ReactNode;
  actions: ReactNode;
  ads: ReactNode;
}) {
  const menu = useContext(FullscreenMenuContext);
  const [open, setOpen] = useState<"map" | "menu" | null>(null);
  const links = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const currentDialog = dialog.current;
    dialog.current?.focus({ preventScroll: true });
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!dialog.current?.contains(target) && !links.current?.contains(target)) setOpen(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector('[aria-label="Ace replay"], [aria-label="Lightning replay"], [aria-label="Animal bonk replay"]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setOpen(null);
    };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", key, true);
      if (previous?.isConnected && (document.activeElement === document.body || currentDialog?.contains(document.activeElement))) previous.focus({ preventScroll: true });
    };
  }, [open]);

  function toggle(next: "map" | "menu") {
    if (open === next) {
      setOpen(null);
      return;
    }
    root.current?.querySelector('[data-game="scene"]')?.dispatchEvent(new CustomEvent("smdg:open-game-popup"));
    setOpen(next);
  }

  const title = open === "map" ? "Map & score" : "Game menu";

  return (
    <>
          <div ref={links} data-game="menu-links" className={`${styles.links} ${fullscreen ? styles.fullscreenLinks : ""}`}>
            <SoundButton />
            <RadioButton />
            {([["map", "Map & score"], ["menu", "Game menu"]] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={open === id}
                onClick={() => toggle(id)}
                className="cursor-pointer whitespace-nowrap rounded-lg bg-desk/90 px-3 py-2 text-sm font-semibold text-neon underline underline-offset-4 hover:brightness-125 focus-visible:outline-2 focus-visible:outline-neon"
              >
                {label}
              </button>
            ))}
          </div>
          {open ? (
            <div
              ref={dialog}
              role="dialog"
              aria-label={title}
              tabIndex={-1}
              data-game-popup={open}
              className={`${styles.popup} ${fullscreen ? styles.fullscreenPopup : ""} ${open === "map" ? styles.map : styles.menuPopup} rounded-xl border border-line bg-desk/95 p-2 text-ink shadow-lg outline-none`}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <div className="mb-1 flex items-center justify-between px-1 text-sm font-bold">
                <h2>{title}</h2>
                <button type="button" aria-label={`Close ${title.toLowerCase()}`} onClick={() => setOpen(null)} className="cursor-pointer px-2 py-0.5 text-sm text-muted hover:text-ink">✕</button>
              </div>
              <div className={styles.content}>
                {open === "map" ? map : (
                  <>
                    <div onClick={(e) => {
                      if ((e.target as HTMLElement).closest("button, a")) setOpen(null);
                    }}>{menu.items}</div>
                    {fullscreen ? <div className={styles.actions}>{actions}</div> : null}
                    <button
                      type="button"
                      className="cursor-pointer rounded-lg border border-line px-3 py-2 text-left text-sm font-semibold text-ink hover:border-neon"
                      onClick={() => {
                        const scene = root.current?.querySelector<HTMLElement>('[data-game="scene"]');
                        if (!scene) return;
                        const show = !scene.hasAttribute("data-show-signs");
                        scene.toggleAttribute("data-show-signs", show);
                        scene.dispatchEvent(new CustomEvent("smdg:toggle-signs", { detail: show }));
                        setOpen(null);
                      }}
                    >
                      {root.current?.querySelector('[data-game="scene"]')?.hasAttribute("data-show-signs") ? "Hide tee signs and disc bag" : "Show tee signs and disc bag"}
                    </button>
                    <button
                      type="button"
                      className="cursor-pointer rounded-lg border border-line px-3 py-2 text-left text-sm font-semibold text-ink hover:border-neon"
                      onClick={() => {
                        root.current?.querySelector('[data-game="scene"]')?.dispatchEvent(new CustomEvent("smdg:nature-guide"));
                        setOpen(null);
                      }}
                    >
                      Nature guide: birds and trees
                    </button>
                    <ShotClockToggle />
                    <GlowToggle />
                    <WildlifeAmount />
                    <CompanionControls />
                    {fullscreen ? ads : null}
                  </>
                )}
              </div>
            </div>
          ) : null}
    </>
  );
}
