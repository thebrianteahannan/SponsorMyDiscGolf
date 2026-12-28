type Tone = (at: number, from: number, to: number, length: number, volume: number, type?: OscillatorType, pan?: number) => void;
type Rasp = (at: number, length: number, volume: number, freq: number, pan: number) => void;

const songs: Record<string, (tone: Tone, rasp: Rasp, at: number, pan: number, pitch: number) => number> = {
  cardinal(tone, _rasp, at, pan, pitch) {
    for (let i = 0; i < 5; i++) tone(at + i * 0.15, (2700 - i * 50) * pitch, (3300 - i * 40) * pitch, 0.11, 0.028, "sine", pan);
    return 0.9;
  },
  jay(tone, rasp, at, pan, pitch) {
    rasp(at, 0.16, 0.02, 1600 * pitch, pan);
    tone(at, 1900 * pitch, 1150 * pitch, 0.18, 0.03, "sawtooth", pan);
    tone(at + 0.24, 1750 * pitch, 1050 * pitch, 0.16, 0.026, "sawtooth", pan);
    return 0.55;
  },
  scrubjay(tone, rasp, at, pan, pitch) {
    rasp(at, 0.12, 0.016, 2100 * pitch, pan);
    tone(at, 2300 * pitch, 1500 * pitch, 0.14, 0.026, "triangle", pan);
    tone(at + 0.18, 2100 * pitch, 1400 * pitch, 0.12, 0.022, "triangle", pan);
    return 0.45;
  },
  robin(tone, _rasp, at, pan, pitch) {
    [2200, 2550, 2350, 2850, 2100, 2480].forEach((f, i) => tone(at + i * 0.16, f * pitch, f * 1.07 * pitch, 0.12, 0.026, "sine", pan));
    return 1.15;
  },
  crow(tone, rasp, at, pan, pitch) {
    rasp(at, 0.22, 0.018, 700 * pitch, pan);
    tone(at, 640 * pitch, 460 * pitch, 0.26, 0.036, "sawtooth", pan);
    tone(at + 0.38, 610 * pitch, 440 * pitch, 0.22, 0.03, "sawtooth", pan);
    return 0.75;
  },
  chickadee(tone, _rasp, at, pan, pitch) {
    tone(at, 3700 * pitch, 3100 * pitch, 0.11, 0.024, "sine", pan);
    tone(at + 0.15, 2550 * pitch, 2320 * pitch, 0.08, 0.02, "sine", pan);
    tone(at + 0.27, 2480 * pitch, 2260 * pitch, 0.08, 0.02, "sine", pan);
    return 0.5;
  },
  mockingbird(tone, _rasp, at, pan, pitch) {
    [2400, 3100, 1800, 3300, 2600, 1500, 2900].forEach((f, i) => tone(at + i * 0.1, f * pitch, f * (i % 2 ? 0.9 : 1.14) * pitch, 0.08, 0.022, "triangle", pan));
    return 0.9;
  },
  gull(tone, rasp, at, pan, pitch) {
    tone(at, 1450 * pitch, 1950 * pitch, 0.14, 0.028, "triangle", pan);
    rasp(at + 0.16, 0.22, 0.016, 1200 * pitch, pan);
    tone(at + 0.18, 1850 * pitch, 860 * pitch, 0.28, 0.026, "triangle", pan);
    return 0.6;
  },
  heron(tone, rasp, at, pan, pitch) {
    rasp(at, 0.3, 0.016, 500 * pitch, pan);
    tone(at, 430 * pitch, 270 * pitch, 0.34, 0.028, "sawtooth", pan);
    return 0.5;
  },
  osprey(tone, _rasp, at, pan, pitch) {
    tone(at, 2200 * pitch, 1500 * pitch, 0.22, 0.026, "sine", pan);
    tone(at + 0.2, 2000 * pitch, 1400 * pitch, 0.28, 0.024, "sine", pan);
    return 0.65;
  },
  hawk(tone, _rasp, at, pan, pitch) {
    tone(at, 1900 * pitch, 820 * pitch, 0.85, 0.028, "sine", pan);
    return 1;
  },
  magpie(tone, rasp, at, pan, pitch) {
    for (let i = 0; i < 6; i++) {
      rasp(at + i * 0.065, 0.04, 0.012, 1400 * pitch, pan);
      tone(at + i * 0.065, (1480 + (i % 2) * 420) * pitch, 1180 * pitch, 0.045, 0.02, "square", pan);
    }
    return 0.55;
  },
  raven(tone, rasp, at, pan, pitch) {
    rasp(at, 0.32, 0.02, 420 * pitch, pan);
    tone(at, 390 * pitch, 280 * pitch, 0.38, 0.036, "sawtooth", pan);
    return 0.55;
  },
  blackbird(tone, _rasp, at, pan, pitch) {
    tone(at, 1550 * pitch, 2150 * pitch, 0.2, 0.026, "sine", pan);
    tone(at + 0.24, 1950 * pitch, 1380 * pitch, 0.26, 0.024, "sine", pan);
    tone(at + 0.56, 2350 * pitch, 1750 * pitch, 0.18, 0.022, "sine", pan);
    return 0.9;
  },
  dove(tone, _rasp, at, pan, pitch) {
    tone(at, 530 * pitch, 470 * pitch, 0.3, 0.028, "sine", pan);
    tone(at + 0.36, 500 * pitch, 450 * pitch, 0.34, 0.026, "sine", pan);
    tone(at + 0.74, 515 * pitch, 460 * pitch, 0.28, 0.022, "sine", pan);
    return 1.1;
  },
  owl(tone, _rasp, at, pan, pitch) {
    tone(at, 420 * pitch, 395 * pitch, 0.24, 0.028, "sine", pan);
    tone(at + 0.3, 355 * pitch, 335 * pitch, 0.2, 0.024, "sine", pan);
    tone(at + 0.54, 400 * pitch, 375 * pitch, 0.3, 0.026, "sine", pan);
    return 1;
  },
  woodpecker(tone, rasp, at, pan, pitch) {
    for (let i = 0; i < 8; i++) rasp(at + i * 0.045, 0.03, 0.02, 900 * pitch, pan);
    tone(at + 0.42, 1800 * pitch, 1400 * pitch, 0.08, 0.02, "square", pan);
    return 0.6;
  },
  goldfinch(tone, _rasp, at, pan, pitch) {
    tone(at, 3200 * pitch, 2800 * pitch, 0.08, 0.02, "sine", pan);
    tone(at + 0.1, 3600 * pitch, 3000 * pitch, 0.08, 0.02, "sine", pan);
    tone(at + 0.22, 2500 * pitch, 3100 * pitch, 0.12, 0.018, "triangle", pan);
    return 0.45;
  },
  goose(tone, rasp, at, pan, pitch) {
    rasp(at, 0.2, 0.016, 600 * pitch, pan);
    tone(at, 520 * pitch, 380 * pitch, 0.28, 0.032, "sawtooth", pan);
    tone(at + 0.32, 500 * pitch, 360 * pitch, 0.24, 0.028, "sawtooth", pan);
    return 0.7;
  },
  ibis(tone, rasp, at, pan, pitch) {
    rasp(at, 0.18, 0.014, 800 * pitch, pan);
    tone(at, 700 * pitch, 480 * pitch, 0.2, 0.024, "triangle", pan);
    return 0.4;
  },
  anhinga(tone, rasp, at, pan, pitch) {
    for (let i = 0; i < 5; i++) rasp(at + i * 0.07, 0.05, 0.014, 1100 * pitch, pan);
    tone(at, 900 * pitch, 640 * pitch, 0.3, 0.02, "sawtooth", pan);
    return 0.5;
  },
  wren(tone, _rasp, at, pan, pitch) {
    for (let i = 0; i < 9; i++) tone(at + i * 0.055, (2800 + (i % 3) * 180) * pitch, (2500 + (i % 2) * 200) * pitch, 0.04, 0.018, "sine", pan);
    return 0.6;
  },
};

export function playBirdCall(tone: Tone, rasp: Rasp, call: string, pan: number, now: number) {
  const pitch = 0.9 + Math.random() * 0.2;
  return (songs[call] ?? songs.robin)(tone, rasp, now + 0.04, pan, pitch);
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
  for (let i = 0; i < 4; i++) tone(at + i * 0.09, 1700, 1100, 0.05, 0.016, "square", pan);
}
