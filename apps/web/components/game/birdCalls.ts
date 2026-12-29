import { BIRD_CLIPS } from "@/lib/game/birdClips";

type Tone = (at: number, from: number, to: number, length: number, volume: number, type?: OscillatorType, pan?: number) => void;

const clips = new Map<string, Promise<AudioBuffer | null>>();

/** Loads a field recording once and shares it between scenes. */
export function loadBirdClip(ctx: AudioContext, id: string) {
  if (!BIRD_CLIPS[id]) return Promise.resolve(null);
  let clip = clips.get(id);
  if (!clip) {
    clip = fetch(`/birds/${id}.mp3`)
      .then((r) => { if (!r.ok) throw new Error(`Bird clip ${id}: ${r.status}`); return r.arrayBuffer(); })
      .then((data) => ctx.decodeAudioData(data))
      .catch(() => { clips.delete(id); return null; });
    clips.set(id, clip);
  }
  return clip;
}

export function playGroundCall(tone: Tone, id: string, pan: number, now: number) {
  const at = now + 0.04;
  if (id === "deer") {
    tone(at, 280, 220, 0.35, 0.02, "sawtooth", pan);
    return;
  }
  if (id === "rabbit" || id === "armadillo") {
    tone(at, 900, 700, 0.08, 0.012, "triangle", pan);
    return;
  }
  if (id === "snake") {
    tone(at, 2800, 1600, 0.28, 0.01, "sawtooth", pan);
    return;
  }
  if (id === "gator") {
    tone(at, 80, 55, 0.55, 0.03, "sawtooth", pan);
    return;
  }
  for (let i = 0; i < 4; i++) tone(at + i * 0.09, 1700, 1100, 0.05, 0.016, "square", pan);
}
