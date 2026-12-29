import * as THREE from "three";
import type { Hole } from "@/lib/game/holes";
import type { Wind } from "@/lib/game/physics";
import type { PublicAd } from "@/lib/game/ads";
import { loadGameAds, shuffledAds } from "@/lib/game/adsClient";

const FALLBACK: PublicAd = {
  id: "default-basket",
  placement: "basket",
  business: "Sponsor My Disc Golf",
  message: "Advertise your business here",
  website: "",
  image: "",
  background: "#f0c93a",
  color: "#1a2418",
};

const WIDTH = 1.55;
const HEIGHT = 0.88;
const COLS = 18;
const ROWS = 10;

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number) {
  let current = size;
  do {
    ctx.font = `bold ${current}px Arial, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    current -= 2;
  } while (current > 18);
}

async function flagTexture(ad: PublicAd) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 576;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = ad.background || "#f0c93a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = ad.color || "#1a2418";
  ctx.lineWidth = 18;
  ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32);

  let image: HTMLImageElement | null = null;
  if (ad.image) {
    image = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = ad.image;
    });
  }

  let left = 48;
  if (image) {
    const box = 280;
    const scale = Math.min(box / image.naturalWidth, box / image.naturalHeight);
    const iw = image.naturalWidth * scale;
    const ih = image.naturalHeight * scale;
    ctx.drawImage(image, 56, (canvas.height - ih) / 2, iw, ih);
    left = 80 + box;
  }
  const available = canvas.width - left - 48;
  const center = left + available / 2;
  ctx.fillStyle = ad.color || "#1a2418";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitText(ctx, ad.business, available, 118);
  ctx.fillText(ad.business, center, ad.message ? canvas.height * 0.42 : canvas.height * 0.5, available);
  if (ad.message) {
    ctx.font = "48px Arial, sans-serif";
    fitText(ctx, ad.message, available, 48);
    ctx.fillText(ad.message, center, canvas.height * 0.68, available);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Cloth flag on the basket pole, printed with the hole sponsor. */
export function createBasketFlag(pin: THREE.Object3D, hole: Hole, shadows: boolean) {
  const beacon = new THREE.Group();
  beacon.position.copy(pin.position);
  if (hole.raisedBasket?.style === "tree") beacon.position.y += 4.5;

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.03, 2.05, 10),
    new THREE.MeshStandardMaterial({ color: 0xc5c9ce, metalness: 0.72, roughness: 0.32 }),
  );
  pole.position.y = 2.88;
  pole.castShadow = shadows;
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.035, 12, 10),
    pole.material,
  );
  finial.position.y = 3.92;
  beacon.add(pole, finial);

  const cloth = new THREE.Group();
  cloth.position.set(0.028, 3.42, 0);
  const geometry = new THREE.PlaneGeometry(WIDTH, HEIGHT, COLS, ROWS);
  geometry.translate(WIDTH / 2, 0, 0);
  const rest = Float32Array.from(geometry.attributes.position.array);
  const material = new THREE.MeshStandardMaterial({
    color: 0xf0c93a,
    roughness: 0.78,
    metalness: 0.02,
    emissive: 0x3a3010,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  const flag = new THREE.Mesh(geometry, material);
  flag.castShadow = shadows;
  flag.frustumCulled = false;
  cloth.add(flag);
  beacon.add(cloth);

  let texture: THREE.CanvasTexture | null = null;
  let disposed = false;
  void loadGameAds().then(async (ads) => {
    const ad = shuffledAds(ads, "basket")[0] ?? FALLBACK;
    const next = await flagTexture(ad);
    if (disposed) {
      next.dispose();
      return;
    }
    texture = next;
    material.map = next;
    material.color.set(0xffffff);
    material.needsUpdate = true;
  }).catch(() => {
    // The yellow flag stays up if the sponsor cannot be loaded.
  });

  beacon.userData.update = (_delta: number, time: number, wind: Wind) => {
    const speed = Math.hypot(wind.x, wind.z);
    cloth.rotation.y = speed > 0.2 ? Math.atan2(wind.z, wind.x) : 0.55;
    const amp = 0.055 + Math.min(0.12, speed * 0.01);
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = rest[i * 3], y = rest[i * 3 + 1];
      const u = x / WIDTH;
      const v = (y + HEIGHT / 2) / HEIGHT;
      const wave = Math.sin(u * 7.2 - time * (3.4 + speed * 0.35) + v * 1.6);
      const ripple = Math.sin(u * 13 - time * (5.2 + speed * 0.2) + v * 3.1);
      pos.setXYZ(
        i,
        x,
        y - u * u * (speed < 1.2 ? 0.07 : 0.02) + wave * amp * 0.34 * u,
        (wave * 0.78 + ripple * 0.32) * amp * u * u,
      );
    }
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
  };

  beacon.userData.disposeFlag = () => {
    disposed = true;
    texture?.dispose();
  };
  return beacon;
}
