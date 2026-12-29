"use client";

import { useMemo, useState, type RefObject } from "react";
import type { Hole, PinColor } from "@/lib/game/holes";
import { COLOR_LOOK, STYLE_LABEL, applyLayout, defaultColor, layoutColors, pinLook } from "@/lib/game/layouts";

export function useLaidHole(source: Hole, lock: RefObject<boolean>) {
  const colors = useMemo(() => layoutColors(source), [source]);
  const [color, setColor] = useState<PinColor>(() => defaultColor(source));
  const hole = useMemo(() => applyLayout(source, color), [source, color]);
  const look = pinLook(hole);
  const picker = (
    <div data-game="layout" className="absolute left-3 top-[4.6rem] z-[33] flex max-w-[calc(100%-16px)] flex-wrap items-center gap-2 rounded-lg bg-desk/90 px-2 py-1.5">
      <span className="text-xs uppercase tracking-wider text-muted">
        Playing {color} · {STYLE_LABEL[look.style]}
      </span>
      {colors.length > 1 ? colors.map((choice) => (
        <button
          key={choice}
          type="button"
          disabled={lock.current}
          onClick={() => { if (!lock.current) setColor(choice); }}
          className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize disabled:opacity-50 ${choice === color ? "border-ink" : "border-line"}`}
          style={{ background: COLOR_LOOK[choice].map, color: choice === "white" || choice === "yellow" || choice === "orange" ? "#1d2329" : "#f7f4ee" }}
        >
          {choice}
        </button>
      )) : null}
    </div>
  );
  return { hole, picker, color };
}
