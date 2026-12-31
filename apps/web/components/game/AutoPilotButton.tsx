"use client";

import { useContext } from "react";
import { AutoPilotContext } from "./autoPilotContext";

export default function AutoPilotButton({ card }: { card: boolean }) {
  const pilot = useContext(AutoPilotContext);
  if (!pilot || card) return null;
  return (
    <button
      type="button"
      aria-pressed={pilot.on}
      onClick={() => pilot.setOn(!pilot.on)}
      className="absolute bottom-14 right-3 z-30 cursor-pointer rounded-lg bg-desk/90 px-3 py-2 text-sm font-semibold text-neon shadow-lg hover:brightness-125"
    >
      {pilot.on ? "Stop auto-pilot" : "Auto-pilot"}
    </button>
  );
}
