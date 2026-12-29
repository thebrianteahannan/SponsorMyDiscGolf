"use client";

import { useSyncExternalStore } from "react";
import { COMPANION_EVENT, readCompanions, setCompanions } from "@/lib/game/companions";
import { DOG_BREEDS } from "@/lib/game/dogGuide";

const subscribe = (listener: () => void) => {
  window.addEventListener(COMPANION_EVENT, listener);
  return () => window.removeEventListener(COMPANION_EVENT, listener);
};
const snapshot = () => JSON.stringify(readCompanions());

export default function CompanionControls() {
  const choice = JSON.parse(useSyncExternalStore(subscribe, snapshot, () => "{\"caddie\":false,\"dog\":\"\"}")) as { caddie: boolean; dog: string };
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-ink">
      <label className="flex items-center justify-between gap-2">
        Caddie
        <select value={choice.caddie ? "on" : "off"} onChange={(e) => setCompanions({ ...choice, caddie: e.target.value === "on" })} className="rounded-md border border-line bg-inset px-2 py-1 text-xs font-normal">
          <option value="off">Off</option>
          <option value="on">On</option>
        </select>
      </label>
      <label className="flex items-center justify-between gap-2">
        Dog
        <select value={choice.dog} onChange={(e) => setCompanions({ ...choice, dog: e.target.value })} className="min-w-0 max-w-[11rem] rounded-md border border-line bg-inset px-2 py-1 text-xs font-normal">
          <option value="">None</option>
          {DOG_BREEDS.map((dog) => <option key={dog.id} value={dog.id}>{dog.name}</option>)}
        </select>
      </label>
    </div>
  );
}
