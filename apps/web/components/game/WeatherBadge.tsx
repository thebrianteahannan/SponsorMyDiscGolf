"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useDistanceUnit } from "@/lib/game/units";
import { subscribeWeather, weatherFor, type WeatherKind } from "@/lib/game/weather";
import { soundOn } from "./gameAudio";
import { useGameSetting } from "./RadioPanel";
import { setWeatherSound, weatherSoundOn } from "./weatherSound";

const ICONS: Record<WeatherKind, string> = { clear: "☀️", cloudy: "☁️", fog: "🌁", rain: "🌧️", storm: "⛈️", snow: "❄️" };

export default function WeatherBadge({ holeId }: { holeId: string }) {
  const weather = useSyncExternalStore(subscribeWeather, () => weatherFor(holeId), () => null);
  const unit = useDistanceUnit();
  const [sound, setSound] = useState(() => typeof window === "undefined" || weatherSoundOn());
  const gameSound = useGameSetting(soundOn, "smdg:game-sound");
  const ref = useRef<HTMLDivElement>(null);
  const shown = Boolean(weather);
  useEffect(() => {
    const scene = ref.current?.closest<HTMLElement>('[data-game="scene"]');
    if (!scene) return;
    scene.style.setProperty("--weather-offset", "20px");
    return () => { scene.style.removeProperty("--weather-offset"); };
  }, [shown]);
  if (!weather) return null;
  const temp = unit === "m" ? `${Math.round(weather.temperature)}°C` : `${Math.round(weather.temperature * 9 / 5 + 32)}°F`;
  const audible = gameSound && (weather.kind === "rain" || weather.kind === "storm");
  return (
    <div ref={ref} data-weather={weather.kind} title="Current weather at this course · Weather data from MET Norway" className="mt-0.5 flex items-center gap-1.5 text-xs text-ink">
      <span aria-hidden="true">{ICONS[weather.kind]}</span>
      <span>{weather.label} · {temp}</span>
      {audible ? (
        <button
          type="button"
          aria-pressed={sound}
          aria-label={sound ? "Mute weather sounds" : "Play weather sounds"}
          onClick={() => { setWeatherSound(!sound); setSound(!sound); }}
          className="cursor-pointer rounded px-1 text-muted hover:text-ink"
        >
          {sound ? "🔊" : "🔇"}
        </button>
      ) : null}
    </div>
  );
}
