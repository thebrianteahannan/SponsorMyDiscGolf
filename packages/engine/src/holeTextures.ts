import * as THREE from "three";

function hash(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number) {
  return noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;
}

function canvasTexture(size: number, paint: (ctx: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) paint(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function createTurfTexture(kind: "rough" | "fairway" | "fringe") {
  return canvasTexture(512, (ctx, size) => {
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = fbm(x / 18, y / 18);
        const blade = hash(x * 0.37, y * 1.7);
        const stripe = kind === "fairway" ? (Math.floor(x / 36) % 2 === 0 ? 5 : -4) : 0;
        const base =
          kind === "rough" ? [34, 62, 32] : kind === "fringe" ? [46, 92, 42] : [58, 118, 52];
        const i = (y * size + x) * 4;
        image.data[i] = base[0] + n * 28 + blade * 16 + stripe;
        image.data[i + 1] = base[1] + n * 36 + blade * 18 + stripe;
        image.data[i + 2] = base[2] + n * 16 + blade * 8;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  });
}

export function createBarkTexture() {
  return canvasTexture(256, (ctx, size) => {
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const grain = fbm(x / 8, y / 28);
        const crack = hash(x * 0.2, y * 0.9) > 0.82 ? -18 : 0;
        const i = (y * size + x) * 4;
        image.data[i] = 78 + grain * 36 + crack;
        image.data[i + 1] = 52 + grain * 22 + crack;
        image.data[i + 2] = 32 + grain * 12;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  });
}

export function createPadTexture() {
  return canvasTexture(256, (ctx, size) => {
    ctx.fillStyle = "#8d8a80";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      const shade = 120 + Math.floor(hash(i, i * 3) * 50);
      ctx.fillStyle = `rgba(${shade},${shade - 4},${shade - 12},0.35)`;
      ctx.fillRect(hash(i, 2) * size, hash(i, 5) * size, 2, 2);
    }
  });
}
