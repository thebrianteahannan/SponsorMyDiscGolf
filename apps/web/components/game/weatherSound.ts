import { soundOn } from "./gameAudio";

const KEY = "smdg-game-weather-sound";

export function weatherSoundOn() {
  try { return window.localStorage.getItem(KEY) !== "0"; } catch { return true; }
}

export function setWeatherSound(on: boolean) {
  try { window.localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* Ignore unavailable storage. */ }
  window.dispatchEvent(new Event("smdg:weather-sound"));
}

/** Weather sounds follow the main sound button as well as their own. */
const audible = () => soundOn() && weatherSoundOn();

/** Rain ambience and thunder made from filtered noise. */
export function createWeatherSound() {
  let ctx: AudioContext | null = null;
  let noise: AudioBuffer | null = null;
  let rain: GainNode | null = null;
  let level = 0;

  function unlock() {
    if (!level || !audible()) return;
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
      noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1800;
      filter.Q.value = 0.4;
      rain = ctx.createGain();
      rain.gain.value = 0;
      source.connect(filter).connect(rain).connect(ctx.destination);
      source.start();
    }
    void ctx.resume().catch(() => undefined);
    sync();
  }

  function sync() {
    if (ctx && rain) rain.gain.setTargetAtTime(audible() && !document.hidden ? level : 0, ctx.currentTime, 0.4);
  }

  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
  window.addEventListener("smdg:weather-sound", unlock);
  window.addEventListener("smdg:weather-sound", sync);
  window.addEventListener("smdg:game-sound", unlock);
  window.addEventListener("smdg:game-sound", sync);
  document.addEventListener("visibilitychange", sync);

  return {
    setRain(amount: number) {
      level = amount ? 0.025 + amount * 0.05 : 0;
      sync();
    },
    thunder(delay: number) {
      if (!ctx || !noise || ctx.state !== "running" || !audible() || document.hidden) return;
      const at = ctx.currentTime + delay;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.playbackRate.value = 0.6;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(420, at);
      filter.frequency.exponentialRampToValueAtTime(70, at + 3.5);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.9, at + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.35, at + 0.6);
      gain.gain.exponentialRampToValueAtTime(0.6, at + 1.1);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 4);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start(at, Math.random());
      source.stop(at + 4.1);
    },
    dispose() {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("smdg:weather-sound", unlock);
      window.removeEventListener("smdg:weather-sound", sync);
      window.removeEventListener("smdg:game-sound", unlock);
      window.removeEventListener("smdg:game-sound", sync);
      document.removeEventListener("visibilitychange", sync);
      void ctx?.close().catch(() => undefined);
      ctx = null;
    },
  };
}
