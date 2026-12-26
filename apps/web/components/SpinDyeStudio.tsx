"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import SpinDyePreview from "@/components/SpinDyePreview";
import { securityRequest } from "@/lib/securityClient";
import { DYE_PATTERNS, randomSpinDye, type DyePattern, type SpinDye } from "@/lib/spinDye";
import { getCurrentUser } from "@/lib/storage";

export default function SpinDyeStudio({
  design,
  onChange,
  onReplay,
  onClose,
}: {
  design: SpinDye;
  onChange: (design: SpinDye, animate?: boolean) => void;
  onReplay: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedDesign, setSavedDesign] = useState("");
  const [error, setError] = useState("");
  const [animation, setAnimation] = useState(0);
  const [loggedIn] = useState(() => Boolean(getCurrentUser()));

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => element?.close();
  }, []);

  function update<K extends keyof SpinDye>(key: K, value: SpinDye[K]) {
    setError("");
    onChange({ ...design, [key]: value });
  }

  function replay() {
    setAnimation((value) => value + 1);
    onReplay();
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      await securityRequest("/api/spin-dyes", { action: "save", name, design });
      setSavedDesign(JSON.stringify(design));
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this disc.");
    } finally {
      setSaving(false);
    }
  }

  const saved = savedDesign === JSON.stringify(design);
  const sliders: Array<{ key: "speed" | "swirl" | "intensity" | "coverage"; label: string }> = [
    { key: "speed", label: "Spin speed" },
    { key: "swirl", label: "Swirl" },
    { key: "intensity", label: "Dye intensity" },
    { key: "coverage", label: "Dye coverage" },
  ];

  return (
    <dialog
      ref={dialog}
      aria-labelledby="spin-dye-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto rounded-2xl border border-line bg-card p-0 text-ink backdrop:bg-black/75"
    >
      <div className="p-5 sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="spin-dye-title" className="font-display text-3xl">Spin dye studio</h2>
            <p className="mt-1 text-sm text-muted">Spin the disc and apply your own dye colors.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close spin dye studio" className="rounded-full border border-line px-3 py-1 text-xl leading-none">×</button>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="flex flex-col items-center justify-center gap-4">
            <div className="w-full max-w-[340px] drop-shadow-xl">
              <SpinDyePreview design={design} spinning animation={animation} />
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:border-neon"
                onClick={() => {
                  onChange(randomSpinDye(), true);
                  setAnimation((value) => value + 1);
                  setError("");
                }}
              >
                Random dye
              </button>
              <button type="button" onClick={replay} className="rounded-full border border-line px-4 py-2 text-sm font-semibold hover:border-neon">
                Replay dyeing
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Dye colors</legend>
              <div className="flex flex-wrap gap-2">
                {design.colors.map((color, index) => (
                  <div key={index} className="flex items-center rounded-lg border border-line bg-inset p-1">
                    <input
                      type="color"
                      aria-label={`Dye color ${index + 1}`}
                      value={color}
                      onChange={(event) => update("colors", design.colors.map((item, i) => i === index ? event.target.value : item))}
                      className="h-8 w-9 cursor-pointer border-0 bg-transparent p-0"
                    />
                    {design.colors.length > 1 ? (
                      <button
                        type="button"
                        aria-label={`Remove dye color ${index + 1}`}
                        onClick={() => update("colors", design.colors.filter((_, i) => i !== index))}
                        className="px-1.5 text-muted hover:text-ink"
                      >
                        ×
                      </button>
                    ) : null}
                  </div>
                ))}
                {design.colors.length < 5 ? (
                  <button type="button" onClick={() => update("colors", [...design.colors, "#ff3cac"])} className="rounded-lg border border-line px-3 py-1 text-sm">
                    + Add color
                  </button>
                ) : null}
              </div>
            </fieldset>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">
                Pattern
                <select
                  value={design.pattern}
                  onChange={(event) => update("pattern", event.target.value as DyePattern)}
                  className="mt-1 block w-full rounded-lg border border-line bg-inset px-3 py-2 capitalize"
                >
                  {DYE_PATTERNS.map((pattern) => <option key={pattern} value={pattern}>{pattern[0].toUpperCase() + pattern.slice(1)}</option>)}
                </select>
              </label>
              <label className="text-sm">
                Base plastic
                <input type="color" aria-label="Base plastic" value={design.base} onChange={(event) => update("base", event.target.value)} className="mt-1 block h-10 w-full cursor-pointer rounded-lg border border-line bg-inset p-1" />
              </label>
            </div>

            {sliders.map(({ key, label }) => (
              <label key={key} className="block text-sm">
                <span className="flex justify-between">
                  <span>{label}</span>
                  <span className="text-muted">{key === "speed" ? (design.speed === 0 ? "Stopped" : `${design.speed.toFixed(1)}×`) : `${design[key]}%`}</span>
                </span>
                <input
                  type="range"
                  aria-label={label}
                  min={0}
                  max={key === "speed" ? 5 : 100}
                  step={key === "speed" ? 0.1 : 1}
                  value={design[key]}
                  onChange={(event) => update(key, Number(event.target.value))}
                  className="mt-1 w-full accent-[#5cff8a]"
                />
              </label>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <label className="flex items-center gap-2">
                Direction
                <select value={design.direction} onChange={(event) => update("direction", event.target.value === "-1" ? -1 : 1)} className="rounded-lg border border-line bg-inset px-2 py-1">
                  <option value={1}>Counterclockwise</option>
                  <option value={-1}>Clockwise</option>
                </select>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={design.showStamp} onChange={(event) => update("showStamp", event.target.checked)} />
                Show stamp
              </label>
            </div>
          </div>
        </div>

        <div className="mt-6 border-t border-line pt-5">
          {loggedIn ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex-1 text-sm">
                Disc name
                <input value={name} onChange={(event) => setName(event.target.value)} maxLength={60} placeholder="Name your disc (optional)" className="mt-1 block w-full rounded-lg border border-line bg-inset px-3 py-2" />
              </label>
              <button type="button" disabled={saving || saved} onClick={() => void save()} className="rounded-full bg-neon px-5 py-2 font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk disabled:opacity-50">
                {saving ? "Saving…" : saved ? "Saved" : "Save to collection"}
              </button>
            </div>
          ) : (
            <p className="text-sm text-muted">
              <Link
                href="/login"
                className="font-semibold text-neon underline"
                onClick={() => {
                  try {
                    window.sessionStorage.setItem("smdg-spin-dye-draft", JSON.stringify(design));
                  } catch {
                    // The design can still be recreated if browser storage is unavailable.
                  }
                }}
              >
                Log in
              </Link>{" "}
              to save this disc to your collection.
            </p>
          )}
          {saved ? <p role="status" className="mt-3 text-sm text-neon">Saved to your collection. <Link href="/profile#spin-dye-collection" className="underline">View your profile</Link></p> : null}
          {error ? <p role="alert" className="mt-3 text-sm text-[#ff8f8f]">{error}</p> : null}
        </div>
      </div>
    </dialog>
  );
}
