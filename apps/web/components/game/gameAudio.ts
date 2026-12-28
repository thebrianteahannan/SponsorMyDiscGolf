import { faunaPool, featuredPlace, loadCoursePlace, type Fauna } from "@/lib/game/fauna";
import type { Hole } from "@/lib/game/holes";
import { BIRD_CLIPS } from "@/lib/game/birdClips";
import { loadBirdClip, playGroundCall } from "./birdCalls";

const KEY = "smdg-game-sound";

export function soundOn() {
  try { return window.localStorage.getItem(KEY) !== "0"; } catch { return true; }
}

export function setSoundOn(on: boolean) {
  try { window.localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* Ignore unavailable storage. */ }
  window.dispatchEvent(new Event("smdg:game-sound"));
}

/** Procedural nature ambience and game sounds. */
export function createGameAudio(canvas: HTMLCanvasElement, hole?: Hole) {
  let ctx: AudioContext | null = null;
  let out: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let breeze: GainNode | null = null;
  let breezeTone: BiquadFilterNode | null = null;
  let nextGust = 0;
  let nextBird = 3;
  let nextSquirrel = 10;
  let quiet = false;
  let hushed = false;
  let soloTurn = 0;
  const singing = new Set<AudioBufferSourceNode>();
  const recent: string[] = [];
  let fauna: Fauna = faunaPool(hole?.id ?? "starter-1", hole ? featuredPlace(hole.id) : null);
  if (hole) void loadCoursePlace(hole.id).then((place) => { fauna = faunaPool(hole.id, place); });

  const audible = () => soundOn() && !document.hidden && canvas.clientWidth > 0;

  function unlock() {
    if (!soundOn()) return;
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
      out = ctx.createGain();
      out.gain.value = 0.8;
      out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      // Cut the low rumble, which sounds like traffic, and leave an airy band that gusts sweep.
      const rumble = ctx.createBiquadFilter();
      rumble.type = "highpass";
      rumble.frequency.value = 260;
      breezeTone = ctx.createBiquadFilter();
      breezeTone.type = "bandpass";
      breezeTone.frequency.value = 450;
      breezeTone.Q.value = 0.9;
      breeze = ctx.createGain();
      breeze.gain.value = 0;
      source.connect(rumble).connect(breezeTone).connect(breeze).connect(out);
      source.start();
    }
    void ctx.resume().catch(() => undefined);
    sync();
  }

  function sync() {
    if (ctx && out) out.gain.setTargetAtTime(audible() ? 0.8 : 0, ctx.currentTime, 0.15);
  }

  const ready = () => Boolean(ctx && out && ctx.state === "running" && audible());

  function tone(at: number, from: number, to: number, length: number, volume: number, type: OscillatorType = "sine", pan = 0) {
    const c = ctx!;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.02, length / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    const panner = c.createStereoPanner();
    panner.pan.value = pan;
    osc.connect(gain).connect(panner).connect(out!);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  function burst(at: number, length: number, volume: number, type: BiquadFilterType, from: number, to: number) {
    const c = ctx!;
    const source = c.createBufferSource();
    source.buffer = noise;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + length * 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(out!);
    source.start(at, Math.random() * 2);
    source.stop(at + length + 0.02);
  }

  /** Plays a species' field recording and returns its length. `solo` silences every other bird first. */
  function sing(id: string, pan: number, volume: number, solo = false) {
    const clip = BIRD_CLIPS[id];
    if (!ctx || !clip) return 0;
    if (solo) {
      soloTurn += 1;
      singing.forEach((s) => s.stop());
      singing.clear();
    }
    const c = ctx, turn = soloTurn;
    void loadBirdClip(c, id).then((buffer) => {
      if (!buffer || c !== ctx || turn !== soloTurn || !audible()) return;
      const source = c.createBufferSource();
      source.buffer = buffer;
      const gain = c.createGain();
      gain.gain.value = volume;
      const panner = c.createStereoPanner();
      panner.pan.value = pan;
      source.connect(gain).connect(panner).connect(out!);
      singing.add(source);
      source.onended = () => singing.delete(source);
      source.start();
    });
    return clip.seconds;
  }

  function bird() {
    const choices = fauna.birds.filter((b) => !recent.includes(b.id));
    const pool = choices.length ? choices : fauna.birds;
    const pick = pool[Math.floor(Math.random() * pool.length)] ?? fauna.birds[0];
    recent.push(pick.id);
    if (recent.length > 3) recent.shift();
    // Some birds are close and some are far away.
    return sing(pick.id, Math.random() * 1.6 - 0.8, 0.06 + Math.random() ** 2 * 0.2);
  }

  function squirrel() {
    const pick = fauna.ground[Math.floor(Math.random() * fauna.ground.length)] ?? fauna.ground[0];
    playGroundCall(tone, pick.id, Math.random() * 1.4 - 0.7, ctx!.currentTime);
  }

  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
  window.addEventListener("smdg:game-sound", unlock);
  window.addEventListener("smdg:game-sound", sync);
  document.addEventListener("visibilitychange", sync);
  let shown = true;
  if (navigator.userActivation?.hasBeenActive) unlock();

  return {
    update(delta: number, wind: number, stormy: boolean, night = false) {
      const now = canvas.clientWidth > 0;
      if (now !== shown) { shown = now; sync(); }
      quiet = stormy;
      if (!ready()) return;
      nextGust -= delta;
      if (nextGust <= 0) {
        nextGust = 1.5 + Math.random() * 3.5;
        const gust = Math.random() ** 1.5;
        const strength = Math.min(0.03, 0.003 + wind * 0.004);
        breeze!.gain.setTargetAtTime(strength * (0.15 + 0.85 * gust), ctx!.currentTime, 0.9);
        breezeTone!.frequency.setTargetAtTime(400 + gust * 450, ctx!.currentTime, 1.1);
      }
      if (!hushed) nextBird -= delta;
      nextSquirrel -= delta;
      if (night) {
        if (nextBird <= 0) {
          nextBird = 6 + Math.random() * 8;
          if (!quiet) nextBird += sing(fauna.region === "europe" ? "tawny" : "owl", Math.random() * 1.6 - 0.8, 0.08 + Math.random() * 0.1);
        }
        return;
      }
      if (nextBird <= 0) {
        const span = quiet ? 10 : 5;
        nextBird = span + Math.random() * 7;
        if (!quiet || Math.random() < 0.25) nextBird += bird();
      }
      if (nextSquirrel <= 0) {
        nextSquirrel = 18 + Math.random() * 22;
        if (!quiet) squirrel();
      }
    },
    /** Plays one bird on its own for the nature guide. */
    learn(id: string) { sing(id, 0, 0.9, true); },
    /** Holds back the background birds while someone is listening to one. */
    hush(on: boolean) {
      hushed = on;
      if (!on) { soloTurn += 1; singing.forEach((s) => s.stop()); singing.clear(); nextBird = Math.max(nextBird, 2); }
    },
    whoosh() {
      if (ready()) burst(ctx!.currentTime, 0.45, 0.18, "bandpass", 500, 2200);
    },
    chains() {
      if (!ready()) return;
      const at = ctx!.currentTime;
      for (let i = 0; i < 9; i++) {
        const f = 1800 + Math.random() * 2600;
        tone(at + i * 0.045 + Math.random() * 0.03, f, f * 0.98, 0.35, 0.05 * (1 - i / 11), "triangle");
      }
      burst(at, 0.25, 0.12, "highpass", 3000, 2000);
    },
    clank() {
      if (!ready()) return;
      const at = ctx!.currentTime;
      tone(at, 1250, 1230, 0.6, 0.08, "triangle");
      tone(at, 2730, 2700, 0.4, 0.04);
    },
    thud() {
      if (ready()) burst(ctx!.currentTime, 0.15, 0.15, "lowpass", 600, 150);
    },
    bonk(bird: boolean) {
      if (!ready()) return;
      const at = ctx!.currentTime;
      tone(at, 520, 180, 0.25, 0.18, "triangle");
      for (let i = 0; i < 4; i++) {
        const s = at + 0.9 + i * 0.16;
        if (bird) tone(s, 2200, 3000, 0.1, 0.05);
        else tone(s, 1400, 1900, 0.06, 0.05, "square");
      }
    },
    zap() {
      if (!ready()) return;
      const at = ctx!.currentTime;
      burst(at, 0.5, 0.5, "highpass", 1200, 400);
      burst(at + 0.05, 2.6, 0.6, "lowpass", 500, 60);
      for (let i = 0; i < 10; i++) tone(at + i * 0.1, 90 + Math.random() * 60, 70, 0.09, 0.05, "sawtooth");
      tone(at + 1.4, 900, 200, 0.5, 0.04, "triangle");
    },
    whistle() {
      if (!ready()) return;
      const at = ctx!.currentTime;
      tone(at, 2600, 2700, 0.25, 0.06);
      tone(at + 0.3, 2600, 2750, 0.5, 0.06);
    },
    dispose() {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("smdg:game-sound", unlock);
      window.removeEventListener("smdg:game-sound", sync);
      document.removeEventListener("visibilitychange", sync);
      void ctx?.close().catch(() => undefined);
      ctx = null;
    },
  };
}

export type GameAudio = ReturnType<typeof createGameAudio>;
