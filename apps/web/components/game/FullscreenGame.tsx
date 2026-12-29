"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import styles from "./fullscreen.module.css";

export const FullscreenMenuContext = createContext<{ visible: boolean; items: ReactNode }>({ visible: true, items: null });

let keepWindowed = false;
/** Keeps the next hole in the windowed layout when the player has left full screen. */
export function carryFullscreen(from: HTMLElement) {
  keepWindowed = !from.closest(`.${styles.root}`);
}

export function useGameFullscreen(root: RefObject<HTMLDivElement | null>) {
  const menu = useContext(FullscreenMenuContext);
  const [enabled, setActive] = useState(() => !keepWindowed);
  const active = enabled && menu.visible;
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
    if (document.fullscreenElement && document.fullscreenElement === root.current) {
      void document.exitFullscreen().catch(() => {});
    }
  }

  useEffect(() => {
    const el = root.current;
    activeRef.current = !keepWindowed;
    keepWindowed = false;
    const changed = () => {
      if (!document.fullscreenElement && activeRef.current && visibleRef.current) {
        activeRef.current = false;
        setActive(false);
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

  return { root, active, enter, exit, className: active ? styles.root : "" };
}

export default function FullscreenGame({
  fs,
  finished,
  message,
}: {
  fs: ReturnType<typeof useGameFullscreen>;
  finished: boolean;
  message: string;
}) {
  const { active } = fs;

  useEffect(() => {
    if (!active) return;
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector('[aria-label="Ace replay"], [aria-label="Lightning replay"], [aria-label="Animal bonk replay"]')) return;
      fs.exit();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  if (!active) return null;

  return (
    <>
      <button type="button" className={styles.exit} onClick={fs.exit} aria-label="Exit full screen">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
        </svg>
      </button>

      <div className={styles.bottom}>
        {!finished ? <div className={styles.message} data-game-message="" style={message === "Choose a disc before throwing." || message === "Choose your putting style." ? { visibility: "hidden" } : undefined}>{message}</div> : null}
        <div className={styles.bar}>
        </div>
      </div>
    </>
  );
}
