"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SpinDyePreview from "@/components/SpinDyePreview";
import { securityRequest } from "@/lib/securityClient";
import type { SavedSpinDye, SpinDye } from "@/lib/spinDye";
import { getAccessToken } from "@/lib/storage";

export default function DyePicker({
  selected,
  onChange,
}: {
  selected?: SpinDye;
  onChange: (dye: SpinDye | undefined) => void;
}) {
  const [discs, setDiscs] = useState<SavedSpinDye[]>([]);
  const [message, setMessage] = useState("Loading your collection…");

  useEffect(() => {
    let active = true;
    let request = 0;
    const load = () => {
      const current = ++request;
      if (!getAccessToken()) {
        void Promise.resolve().then(() => {
          if (active && current === request) {
            setDiscs([]);
            setMessage("Log in to use the spin dyes saved in your collection.");
          }
        });
        return;
      }
      void securityRequest<{ discs: SavedSpinDye[] }>("/api/spin-dyes")
        .then((data) => {
          if (!active || current !== request) return;
          setDiscs(data.discs);
          setMessage(data.discs.length ? "" : "You haven't saved any spin dyes yet.");
        })
        .catch(() => {
          if (!active || current !== request) return;
          setDiscs([]);
          setMessage("Could not load your spin dye collection.");
        });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, []);

  const selectedKey = selected ? JSON.stringify(selected) : "";
  const selectedIndex = selected ? discs.findIndex((d) => JSON.stringify(d.design) === selectedKey) : -1;
  const buttonClass = (active: boolean) =>
    `rounded-lg border p-2 text-center text-xs ${active ? "border-neon bg-neon/15 text-neon" : "border-line text-muted hover:text-ink"}`;

  return (
    <div role="group" aria-label="Disc dye">
      <h2 className="mb-2 font-display text-xl">Disc dye</h2>
      <div className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto p-0.5">
        <button type="button" aria-pressed={!selected} onClick={() => onChange(undefined)} className={buttonClass(!selected)}>
          <span className="flex aspect-square items-center justify-center">
            <span className="h-4/5 w-4/5 rounded-full border-2 border-line bg-inset" />
          </span>
          <span className="mt-1 block font-semibold">Default</span>
        </button>
        {discs.map((disc, index) => (
          <button
            type="button"
            key={disc.id}
            aria-label={`Use ${disc.name}`}
            aria-pressed={index === selectedIndex}
            onClick={() => onChange(disc.design)}
            className={buttonClass(index === selectedIndex)}
          >
            <SpinDyePreview design={disc.design} />
            <span className="mt-1 block break-words font-semibold">{disc.name}</span>
          </button>
        ))}
      </div>
      {message ? (
        <p className="mt-2 text-xs text-muted">
          {message} <Link href="/" className="underline">Create a spin dye</Link>
        </p>
      ) : null}
    </div>
  );
}
