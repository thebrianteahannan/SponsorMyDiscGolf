"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { GameHoleContext, saveReturnHole } from "./gameReturn";
import Link from "next/link";
import { getAccessToken, getCurrentUser, getRefreshToken, refreshCurrentUser } from "@/lib/storage";

const FIRST_DELAY = 45;
const REPEAT_DELAY = 180;
const DISPLAY_TIME = 15;
const SNOOZE = "smdg-game-signup-snooze";
const today = () => new Date().toDateString();

function snoozed() {
  try { return window.localStorage.getItem(SNOOZE) === today(); } catch { return false; }
}

// Keep the schedule when the player switches to another hole.
let elapsed = 0;
let delay = FIRST_DELAY;

function loggedIn() {
  try {
    return Boolean(getCurrentUser() || getAccessToken() || getRefreshToken());
  } catch {
    return false;
  }
}

export default function SignupReminder({ paused }: { paused: boolean }) {
  const hole = useContext(GameHoleContext);
  const [visible, setVisible] = useState(false);
  const [snooze, setSnooze] = useState(false);
  const pausedRef = useRef(paused);
  const anchor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    let shownFor = 0;
    let showing = false;
    const hide = () => {
      showing = false;
      setVisible(false);
    };
    const dismiss = () => hide();
    const el = anchor.current;
    el?.addEventListener("smdg:dismiss-signup", dismiss);

    const timer = window.setInterval(() => {
      let user = null;
      try { user = getCurrentUser(); } catch { user = null; }
      if (user) {
        if (showing) hide();
        return;
      }
      if (loggedIn()) {
        void refreshCurrentUser();
        if (showing) hide();
        return;
      }
      const scene = el?.parentElement;
      if (!scene || document.hidden || scene.getClientRects().length === 0) return;

      const throwControls = scene.querySelector<HTMLElement>("[data-throw-panel-toggle]");
      if (scene.clientWidth < 640 && throwControls && throwControls.getClientRects().length) {
        if (showing) hide();
        return;
      }

      if (showing) {
        shownFor++;
        if (shownFor >= DISPLAY_TIME) hide();
        return;
      }

      if (snoozed()) return;
      elapsed++;
      if (elapsed < delay || pausedRef.current) return;

      const overlay = [...scene.querySelectorAll<HTMLElement>("[data-disc-bag], [data-misfire], [role=dialog], [data-exploring]")]
        .some((node) => !node.hidden);
      if (overlay || scene.closest("[data-exploring]") || document.querySelector('#game-fullscreen-drawer[data-open="true"]')) return;

      elapsed = 0;
      delay = REPEAT_DELAY;
      shownFor = 0;
      showing = true;
      setSnooze(false);
      setVisible(true);
    }, 1000);

    return () => {
      window.clearInterval(timer);
      el?.removeEventListener("smdg:dismiss-signup", dismiss);
    };
  }, []);

  return (
    <div ref={anchor} data-signup-reminder className="pointer-events-none absolute inset-x-0 bottom-24 sm:bottom-12 z-[28] flex justify-center px-2">
      {visible && !paused ? (
        <aside aria-label="Sign up reminder" className="pointer-events-auto relative w-[380px] max-w-full rounded-xl border border-neon/60 bg-desk/95 p-3 pr-9 text-ink shadow-lg">
          <button
            type="button"
            aria-label="Dismiss sign up reminder"
            onClick={() => anchor.current?.dispatchEvent(new Event("smdg:dismiss-signup"))}
            className="absolute right-2 top-2 cursor-pointer rounded px-1.5 text-sm text-muted hover:text-ink"
          >
            ✕
          </button>
          <p className="text-sm font-semibold">Play as yourself</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Sign up to create your own avatar and play as yourself, using your rating and skill level.
          </p>
          <div className="mt-2 flex items-center gap-3 text-xs">
            <Link href="/profile?returnTo=game" onClick={() => saveReturnHole(hole)} className="rounded-full bg-neon px-3 py-1.5 font-bold text-desk hover:brightness-110">Sign up</Link>
            <Link href="/login?returnTo=game" onClick={() => saveReturnHole(hole)} className="font-semibold text-neon underline">Log in</Link>
          </div>
          <label className="mt-2 flex w-fit cursor-pointer items-center gap-1.5 text-xs text-muted">
            <input type="checkbox" checked={snooze} className="accent-neon" onChange={(e) => {
              setSnooze(e.target.checked);
              try {
                if (e.target.checked) window.localStorage.setItem(SNOOZE, today());
                else window.localStorage.removeItem(SNOOZE);
              } catch { /* The reminder may return if storage is unavailable. */ }
            }} />
            Don&apos;t show me again today
          </label>
        </aside>
      ) : null}
    </div>
  );
}
