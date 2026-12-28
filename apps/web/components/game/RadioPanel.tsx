"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { setSoundOn, soundOn } from "./gameAudio";
import { addTracks, holdRadio, playTrack, radioState, removeTrack, serverRadio, setRadioVolume, subscribeRadio, toggleRadio } from "./radio";

export function useGameSetting(read: () => boolean, event: string) {
  return useSyncExternalStore((l) => { window.addEventListener(event, l); return () => window.removeEventListener(event, l); }, read, () => true);
}

export default function RadioPanel({ onClose }: { onClose: () => void }) {
  const radio = useSyncExternalStore(subscribeRadio, radioState, serverRadio);
  const sound = useGameSetting(soundOn, "smdg:game-sound");
  const track = radio.tracks[radio.index];
  const button = "cursor-pointer rounded-lg border border-line px-3 py-1.5 text-sm font-semibold hover:border-neon disabled:opacity-40";
  return (
    <div role="dialog" aria-label="Radio" data-radio="" className="absolute bottom-16 right-3 z-40 flex max-h-[calc(100%-80px)] w-72 max-w-[calc(100%-16px)] flex-col gap-2 overflow-y-auto rounded-xl border border-line bg-desk/95 p-3 text-ink shadow-lg max-sm:bottom-28">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold">📻 Disc Golf Radio</h2>
        <button type="button" aria-label="Close radio" onClick={onClose} className="cursor-pointer px-1 text-muted hover:text-ink">✕</button>
      </div>
      {track ? (
        <>
          <div className="rounded-lg bg-inset p-2 text-center">
            <div className="truncate text-sm font-semibold text-neon">{track.title}</div>
            {track.artist ? <div className="truncate text-xs text-muted">{track.artist}</div> : null}
          </div>
          <div className="flex justify-center gap-2">
            <button type="button" aria-label="Previous track" className={button} onClick={() => playTrack(radio.index - 1)}>⏮</button>
            <button type="button" aria-label={radio.playing ? "Pause radio" : "Play radio"} className={button} onClick={toggleRadio}>{radio.playing ? "⏸" : "▶"}</button>
            <button type="button" aria-label="Next track" className={button} onClick={() => playTrack(radio.index + 1)}>⏭</button>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted">
            Volume
            <input type="range" min={0} max={1} step={0.05} value={radio.volume} onChange={(e) => setRadioVolume(Number(e.target.value))} className="min-w-0 flex-1" />
          </label>
          <ul className="max-h-32 space-y-1 overflow-y-auto text-xs">
            {radio.tracks.map((t, i) => (
              <li key={t.id} className="flex items-center gap-1">
                <button type="button" onClick={() => playTrack(i)} className={`min-w-0 flex-1 cursor-pointer truncate rounded px-1.5 py-1 text-left hover:bg-inset ${i === radio.index ? "text-neon" : ""}`}>{t.title}</button>
                {t.local ? <button type="button" aria-label={`Remove ${t.title}`} onClick={() => removeTrack(t.id)} className="cursor-pointer px-1 text-muted hover:text-ink">✕</button> : null}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-xs text-muted">{radio.loaded ? "No music on the station yet. Add songs from this device to start listening." : "Tuning in…"}</p>
      )}
      {radio.error ? <p role="alert" className="text-xs text-red-400">{radio.error}</p> : null}
      <label className={`${button} text-center`}>
        Add music from this device
        <input type="file" accept="audio/*" multiple className="sr-only" onChange={(e) => { if (e.target.files) void addTracks(Array.from(e.target.files)); e.target.value = ""; }} />
      </label>
      <label className="flex cursor-pointer items-center justify-between border-t border-line pt-2 text-sm">
        Nature and game sounds
        <input type="checkbox" checked={sound} onChange={(e) => setSoundOn(e.target.checked)} />
      </label>
    </div>
  );
}

export function SoundButton() {
  const sound = useGameSetting(soundOn, "smdg:game-sound");
  return (
    <button
      type="button"
      data-sound-button=""
      aria-label={sound ? "Turn sounds off" : "Turn sounds on"}
      aria-pressed={sound}
      title={sound ? "Turn sounds off" : "Turn sounds on"}
      onClick={() => setSoundOn(!sound)}
      className="cursor-pointer whitespace-nowrap rounded-lg bg-desk/90 px-3 py-2 text-sm font-semibold text-neon hover:brightness-125 focus-visible:outline-2 focus-visible:outline-neon"
    >
      {sound ? "🔊" : "🔇"}
    </button>
  );
}

export function RadioButton() {
  const [open, setOpen] = useState<HTMLElement | null>(null);
  const radio = useSyncExternalStore(subscribeRadio, radioState, serverRadio);
  useEffect(() => holdRadio(), []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); setOpen(null); } };
    const outside = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest("[data-radio], [data-radio-button]")) setOpen(null); };
    window.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", outside, true);
    return () => { window.removeEventListener("keydown", key, true); document.removeEventListener("pointerdown", outside, true); };
  }, [open]);
  return (
    <>
      <button
        type="button"
        data-radio-button=""
        aria-label="Radio"
        title={radio.playing ? `Radio · ${radio.tracks[radio.index]?.title ?? ""}` : "Radio and sound"}
        aria-expanded={Boolean(open)}
        onClick={(e) => {
          const scene = e.currentTarget.closest<HTMLElement>('[data-game="scene"]');
          scene?.dispatchEvent(new CustomEvent("smdg:open-game-popup"));
          setOpen((o) => o ? null : scene);
        }}
        className="cursor-pointer whitespace-nowrap rounded-lg bg-desk/90 px-3 py-2 text-sm font-semibold text-neon hover:brightness-125 focus-visible:outline-2 focus-visible:outline-neon"
      >
        {radio.playing ? "🎶" : "📻"}
      </button>
      {open ? createPortal(<RadioPanel onClose={() => setOpen(null)} />, open) : null}
    </>
  );
}
