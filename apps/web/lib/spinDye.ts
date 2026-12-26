export const DYE_PATTERNS = ["spiral", "rings", "splatter", "waves"] as const;
export type DyePattern = (typeof DYE_PATTERNS)[number];

export type SpinDye = {
  colors: string[];
  base: string;
  pattern: DyePattern;
  speed: number;
  direction: 1 | -1;
  swirl: number;
  intensity: number;
  coverage: number;
  showStamp: boolean;
  seed: number;
};

export type SavedSpinDye = {
  id: string;
  name: string;
  createdAt: string;
  design: SpinDye;
};

const palettes = [
  ["#ff3cac", "#784ba0", "#2b86c5"],
  ["#ff512f", "#f09819", "#dd2476"],
  ["#00c9a7", "#0081cf", "#845ec2"],
  ["#ff006e", "#8338ec", "#ffbe0b", "#3a86ff"],
  ["#06d6a0", "#118ab2", "#073b4c"],
  ["#f72585", "#7209b7", "#4361ee", "#4cc9f0"],
  ["#ff7b00", "#ff0054", "#390099"],
  ["#38ef7d", "#11998e", "#f9d423"],
  ["#ff4e50", "#fc913a", "#f9d423", "#e84393"],
  ["#00f5d4", "#7b2cbf", "#ff006e"],
];

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSpinDye(): SpinDye {
  const palette = palettes[Math.floor(Math.random() * palettes.length)];
  return {
    colors: [...palette],
    base: Math.random() < 0.8 ? "#f7f4ea" : "#fff0b3",
    pattern: DYE_PATTERNS[Math.floor(Math.random() * DYE_PATTERNS.length)],
    speed: Math.round((1 + Math.random() * 2) * 10) / 10,
    direction: Math.random() < 0.5 ? 1 : -1,
    swirl: Math.round(35 + Math.random() * 55),
    intensity: Math.round(75 + Math.random() * 25),
    coverage: Math.round(70 + Math.random() * 30),
    showStamp: true,
    seed: Math.floor(Math.random() * 2147483647),
  };
}

export function parseSpinDye(value: unknown): SpinDye | null {
  if (!value || typeof value !== "object") return null;
  const d = value as Record<string, unknown>;
  const color = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
  const number = (v: unknown, min: number, max: number): v is number =>
    typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  if (
    !Array.isArray(d.colors) || d.colors.length < 1 || d.colors.length > 5 || !d.colors.every(color) ||
    !color(d.base) || !DYE_PATTERNS.includes(d.pattern as DyePattern) ||
    !number(d.speed, 0, 5) || (d.direction !== 1 && d.direction !== -1) ||
    !number(d.swirl, 0, 100) || !number(d.intensity, 0, 100) || !number(d.coverage, 0, 100) ||
    typeof d.showStamp !== "boolean" || !number(d.seed, 0, 2147483647) || !Number.isInteger(d.seed)
  ) return null;
  return {
    colors: [...d.colors] as string[],
    base: d.base,
    pattern: d.pattern as DyePattern,
    speed: d.speed,
    direction: d.direction,
    swirl: d.swirl,
    intensity: d.intensity,
    coverage: d.coverage,
    showStamp: d.showStamp,
    seed: d.seed,
  };
}

function rgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function noise(x: number, y: number, seed: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed);
  const b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed);
  const d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function renderSpinDye(design: SpinDye, size = 512, target?: HTMLCanvasElement) {
  const canvas = target ?? document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const image = ctx.createImageData(size, size);
  const random = seeded(design.seed);
  const phase = random() * Math.PI * 2;
  const arms = 2 + Math.floor(random() * 4);
  const colors = design.colors.map(rgb);
  const base = rgb(design.base);
  const swirl = (design.swirl / 100) * (2 + design.speed * 1.8) * design.direction;
  const coverage = design.coverage / 100;
  const intensity = design.intensity / 100;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = ((px + 0.5) / size) * 2 - 1;
      const y = ((py + 0.5) / size) * 2 - 1;
      const r = Math.sqrt(x * x + y * y);
      const angle = Math.atan2(y, x);
      const n = noise(x * 4 + 8, y * 4 + 8, design.seed);
      const fine = noise(x * 22 + 30, y * 22 + 30, design.seed + 1);
      const twisted = angle + r * swirl + (n - 0.5) * 1.8;
      let wave: number;
      let field: number;

      if (design.pattern === "rings") {
        wave = Math.sin(r * (18 + design.speed * 3) + Math.sin(twisted * 3) * 1.4 + n * 4 + phase);
        field = r * 3.5 + n * 1.3 + Math.sin(twisted * 2) * 0.25;
      } else if (design.pattern === "splatter") {
        const sx = Math.cos(twisted) * r;
        const sy = Math.sin(twisted) * r;
        const drops = noise(sx * 9 + 12, sy * 9 + 12, design.seed + 2);
        wave = Math.sin(twisted * arms + r * 5 + phase) * 0.35 + (drops - 0.5) * 2.1 + (fine - 0.5) * 0.5;
        field = drops * 3 + n * 2 + r;
      } else if (design.pattern === "waves") {
        wave = Math.sin(twisted * (arms + 1) + Math.sin(r * 12 + phase) * 2.5 + n * 2);
        field = r * 2 + Math.sin(twisted * 2 + phase) * 0.8 + n;
      } else {
        wave = Math.sin(twisted * arms + r * 4 + phase);
        field = r * 2.2 + n * 1.4 + Math.cos(twisted * 2 + phase) * 0.65;
      }

      const streaks = 0.5 + 0.5 * Math.sin(twisted * (arms * 7) + fine * 5 + r * 16);
      const value = (wave + 1) / 2 * 0.78 + streaks * 0.12 + fine * 0.1;
      const threshold = 1 - coverage;
      const mask = coverage <= 0 ? 0 : Math.max(0, Math.min(1, (value - threshold * 0.85) / 0.18));
      const alpha = mask * intensity * (0.82 + fine * 0.18);

      let position = ((field % 1) + 1) % 1;
      if (colors.length > 1) {
        position = position < 0.5 ? position * 2 : (1 - position) * 2;
        position *= colors.length - 1;
      } else {
        position = 0;
      }
      const index = Math.min(colors.length - 1, Math.floor(position));
      const next = Math.min(colors.length - 1, index + 1);
      const blend = position - index;
      const offset = (py * size + px) * 4;
      for (let c = 0; c < 3; c++) {
        const dye = colors[index][c] + (colors[next][c] - colors[index][c]) * blend;
        image.data[offset + c] = base[c] + (dye - base[c]) * alpha;
      }
      image.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
