"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject, type PointerEvent } from "react";
import styles from "./fullscreen.module.css";

export const FullscreenMenuContext = createContext<{ visible: boolean; items: ReactNode }>({ visible: true, items: null });

export function useGameFullscreen(root: RefObject<HTMLDivElement | null>) {
  const menu = useContext(FullscreenMenuContext);
  const [enabled, setActive] = useState(true);
  const active = enabled && menu.visible;
  const [open, setOpen] = useState(false);
  const activeRef = useRef(true);
  const visibleRef = useRef(menu.visible);

  useEffect(() => {
    visibleRef.current = menu.visible;
    if (!menu.visible && document.fullscreenElement && document.fullscreenElement === root.current) {
      void document.exitFullscreen().catch(() => {});
    }
  }, [menu.visible, root]);

  function enter() {
    const el = root.current;
    if (!el) return;
    activeRef.current = true;
    setActive(true);
    setOpen(false);
    if (el.requestFullscreen) {
      void el.requestFullscreen({ navigationUI: "hide" }).then(() => {
        if (!activeRef.current && document.fullscreenElement === el) {
          void document.exitFullscreen().catch(() => {});
        }
      }).catch(() => {
        // iPhones and other browsers without element fullscreen use the viewport-filling layout.
      });
    }
  }

  function exit() {
    activeRef.current = false;
    setActive(false);
    setOpen(false);
    if (document.fullscreenElement && document.fullscreenElement === root.current) {
      void document.exitFullscreen().catch(() => {});
    }
  }

  useEffect(() => {
    const el = root.current;
    activeRef.current = true;
    const changed = () => {
      if (!document.fullscreenElement && activeRef.current && visibleRef.current) {
        activeRef.current = false;
        setActive(false);
        setOpen(false);
      }
    };
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      activeRef.current = false;
      if (el && document.fullscreenElement === el) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, [root]);

  useEffect(() => {
    if (!active) return;
    const body = document.body.style.overflow;
    const html = document.documentElement.style.overflow;
    const main = root.current?.closest("main");
    const zIndex = main?.style.zIndex ?? "";
    if (main) main.style.zIndex = "90";
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      if (main) main.style.zIndex = zIndex;
      document.body.style.overflow = body;
      document.documentElement.style.overflow = html;
    };
  }, [active, root]);

  return { root, active, open, setOpen, enter, exit, menu: menu.items, className: active ? styles.root : "" };
}

export default function FullscreenGame({
  fs,
  putting,
  flying,
  finished,
  message,
  onThrow,
  onSkip,
}: {
  fs: ReturnType<typeof useGameFullscreen>;
  putting?: boolean;
  flying: boolean;
  finished: boolean;
  message: string;
  onThrow: () => void;
  onSkip: () => void;
}) {
  const content = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<"controls" | "map" | "menu">("controls");
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const { active, open, setOpen, root } = fs;

  useLayoutEffect(() => {
    // On the initial render, the parent's ref is attached after this child effect.
    const el = root.current ?? content.current?.closest("aside")?.parentElement;
    if (!active || !el || !content.current) return;
    const controls = el.querySelector<HTMLElement>('[data-game="controls"]');
    const actions = el.querySelector<HTMLElement>('[data-game="actions"]');
    const maps = el.querySelector<HTMLElement>('[data-game="maps"]');
    const ads = actions?.previousElementSibling as HTMLElement | null;
    const nodes = [controls, actions, maps, ads].filter((n): n is HTMLElement => Boolean(n));
    const saved = nodes.map((node) => {
      const marker = document.createComment("game-control");
      node.parentNode!.insertBefore(marker, node);
      content.current!.appendChild(node);
      return { node, marker };
    });
    return () => {
      for (const { node, marker } of saved) {
        if (marker.parentNode) marker.parentNode.insertBefore(node, marker);
        marker.remove();
      }
    };
  }, [active, root]);

  useEffect(() => {
    if (!active) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector('[aria-label="Ace replay"]')) return;
      if (open) setOpen(false);
      else fs.exit();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  if (!active) return null;

  function down(e: PointerEvent<HTMLElement>) {
    gesture.current = { x: e.clientX, y: e.clientY };
    swiped.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function up(e: PointerEvent<HTMLElement>) {
    const start = gesture.current;
    gesture.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const side = window.matchMedia("(min-width: 768px), (orientation: landscape) and (max-height: 540px)").matches;
    const delta = side && Math.abs(dx) > Math.abs(dy) ? dx : dy;
    if (Math.abs(delta) < 30) return;
    swiped.current = true;
    setOpen(delta < 0);
  }

  const swipe = {
    onPointerDown: down,
    onPointerUp: up,
    onPointerCancel: () => { gesture.current = null; },
  };

  function toggle() {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    setOpen(!open);
  }

  return (
    <>
      <button type="button" className={styles.exit} onClick={fs.exit} aria-label="Exit full screen">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
        </svg>
      </button>

      <aside id="game-fullscreen-drawer" className={styles.drawer} data-open={open} data-tab={tab} inert={!open} aria-label="Game controls">
        <div className={styles.drawerHeader}>
          <button type="button" className={styles.handle} aria-label="Hide controls" aria-expanded={open} aria-controls="game-fullscreen-drawer" onClick={toggle} {...swipe}>
            <span />
            <span className={styles.handleText}>Swipe to hide</span>
          </button>
          <div className={styles.tabs} role="tablist" aria-label="Game control panels">
            <button type="button" role="tab" aria-selected={tab === "controls"} onClick={() => { setTab("controls"); content.current?.scrollTo({ top: 0 }); }}>Disc &amp; throw</button>
            <button type="button" role="tab" aria-selected={tab === "map"} onClick={() => { setTab("map"); content.current?.scrollTo({ top: 0 }); }}>Map &amp; score</button>
            {fs.menu ? <button type="button" role="tab" aria-selected={tab === "menu"} onClick={() => { setTab("menu"); content.current?.scrollTo({ top: 0 }); }}>Game menu</button> : null}
          </div>
          <button type="button" className={styles.close} onClick={() => setOpen(false)} aria-label="Close controls">✕</button>
        </div>
        <div ref={content} className={styles.content} hidden={tab === "menu"} />
        {fs.menu && tab === "menu" ? <div className={styles.content} onClick={(e) => { if ((e.target as HTMLElement).closest("button")) setOpen(false); }}>{fs.menu}</div> : null}
      </aside>

      {!open ? (
        <button type="button" className={styles.edgeToggle} aria-label="Show controls" aria-expanded={open} aria-controls="game-fullscreen-drawer" onClick={toggle} {...swipe}>
          <span aria-hidden="true">‹</span>
          <span>Controls</span>
        </button>
      ) : null}

      <div className={styles.bottom}>
        {!finished ? <div className={styles.message}>{message}</div> : null}
        <div className={styles.bar}>
          <button type="button" className={styles.controlsButton} aria-expanded={open} aria-controls="game-fullscreen-drawer" onClick={toggle} {...swipe}>
            <span aria-hidden="true">{open ? "⌄" : "⌃"}</span> {open ? "Hide controls" : "Controls"}
          </button>
          {!finished ? (
            flying ? (
              <button type="button" className={styles.throw} onClick={onSkip}>Skip animation</button>
            ) : (
              <button type="button" className={styles.throw} onClick={() => { setOpen(false); onThrow(); }}>{putting ? "Putt" : "Throw disc"}</button>
            )
          ) : null}
        </div>
      </div>
    </>
  );
}
