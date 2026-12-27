import * as THREE from "three";
import { basketOf, headingTo, segmentDistance, holeLength, inWater, pointAlong, teeOf, type Hole, type Point } from "@/lib/game/holes";
import type { PublicAd } from "@/lib/game/ads";
import { loadGameAds, shuffledAds, trackAds } from "@/lib/game/adsClient";

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, weight = "bold") {
  let current = size;
  do {
    ctx.font = `${weight} ${current}px Arial, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    current -= 2;
  } while (current > 16);
}

async function makeTexture(ad: PublicAd, label: string, aspect: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = Math.round(1024 / aspect);
  const wide = aspect > 3;
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = ad.background;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = ad.color;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.globalAlpha = 1;

  let image: HTMLImageElement | null = null;
  if (ad.image) {
    image = await new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = ad.image;
    });
  }

  let left = 30;
  if (image) {
    const box = wide ? h - 50 : h * 0.62;
    const scale = Math.min(box / image.naturalWidth, box / image.naturalHeight);
    const iw = image.naturalWidth * scale;
    const ih = image.naturalHeight * scale;
    ctx.drawImage(image, 35 + (box - iw) / 2, (h - ih) / 2, iw, ih);
    left = 55 + box;
  }
  const center = (left + w - 30) / 2;
  const available = w - left - 30;
  ctx.fillStyle = ad.color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitText(ctx, label.toUpperCase(), available, wide ? 28 : 34);
  ctx.fillText(label.toUpperCase(), center, h * 0.20, available);
  fitText(ctx, ad.business, available, wide ? 76 : 100);
  ctx.fillText(ad.business, center, h * 0.50, available);
  if (ad.message) {
    fitText(ctx, ad.message, available, wide ? 34 : 44, "normal");
    ctx.fillText(ad.message, center, h * 0.78, available);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createSponsorAds(scene: THREE.Scene, hole: Hole) {
  const group = new THREE.Group();
  scene.add(group);
  let disposed = false;
  const textures: THREE.Texture[] = [];
  const backing = new THREE.MeshStandardMaterial({ color: "#303630", roughness: 0.8 });
  const post = new THREE.MeshStandardMaterial({ color: "#5b4632", roughness: 0.9 });

  function clear() {
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.dispose();
      }
    });
    textures.forEach((texture) => texture.dispose());
    backing.dispose();
    post.dispose();
    scene.remove(group);
  }

  function face(object: THREE.Object3D, from: Point, toward: Point) {
    object.rotation.y = Math.atan2(toward.x - from.x, -(toward.z - from.z));
  }

  function panel(texture: THREE.Texture, width: number, height: number, p: Point, y: number, toward: Point) {
    const holder = new THREE.Group();
    holder.position.set(p.x, y, -p.z);
    face(holder, p, toward);
    const front = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: texture }),
    );
    front.position.z = 0.045;
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: texture }),
    );
    back.rotation.y = Math.PI;
    back.position.z = -0.045;
    const base = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, height + 0.08, 0.07), backing);
    holder.add(base, front, back);
    group.add(holder);
    return holder;
  }

  function support(height: number, offsetX: number, holder: THREE.Group) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, height, 0.1), post);
    mesh.position.set(offsetX, -holder.position.y + height / 2, -0.08);
    holder.add(mesh);
  }

  void loadGameAds().then(async (ads) => {
    if (disposed || !ads.length) return;
    const tee = teeOf(hole);
    const basket = basketOf(hole);
    const teeAds = shuffledAds(ads, "tee");
    const basketAds = shuffledAds(ads, "basket");
    const wallAds = shuffledAds(ads, "ob");
    const used: string[] = [];

    const teeAd = teeAds[0];
    const basketAd = basketAds[0];
    const [teeTexture, basketTexture] = await Promise.all([
      teeAd ? makeTexture(teeAd, "Tee sponsor", 2) : null,
      basketAd ? makeTexture(basketAd, "Hole sponsor", 2) : null,
    ]);
    if (teeTexture) textures.push(teeTexture);
    if (basketTexture) textures.push(basketTexture);

    if (teeAd && teeTexture) {
      const heading = hole.path.length > 1 ? headingTo(tee, hole.path[1]) : 0;
      const p = {
        x: tee.x + Math.cos(heading) * 3.6 + Math.sin(heading) * 4.5,
        z: tee.z - Math.sin(heading) * 3.6 + Math.cos(heading) * 4.5,
      };
      const viewer = { x: tee.x - Math.sin(heading) * 7, z: tee.z - Math.cos(heading) * 7 };
      const sign = panel(teeTexture, 3.2, 1.6, p, 1.65, viewer);
      support(2.4, -1.25, sign);
      support(2.4, 1.25, sign);
      used.push(teeAd.id);
    }

    if (basketAd && basketTexture) {
      const count = 8;
      const radius = 1.35;
      const start = headingTo(basket, hole.path.length > 1 ? hole.path[hole.path.length - 2] : tee);
      for (let i = 0; i < count; i++) {
        const a = start + i * Math.PI * 2 / count;
        const p = { x: basket.x + Math.sin(a) * radius, z: basket.z + Math.cos(a) * radius };
        const outward = { x: basket.x + Math.sin(a) * 3, z: basket.z + Math.cos(a) * 3 };
        const width = 2 * radius * Math.tan(Math.PI / count);
        panel(basketTexture, width, width / 2, p, width / 4 + 0.03, outward);
      }
      used.push(basketAd.id);
    }

    if (wallAds.length) {
      const wallTextures = await Promise.all(wallAds.slice(0, 6).map((ad) => makeTexture(ad, "Out of bounds", 4)));
      textures.push(...wallTextures);
      const length = holeLength(hole);
      let index = 0;
      for (const fraction of [0.16, 0.36, 0.56, 0.76, 0.94]) {
        for (const side of [-1, 1]) {
          const candidates = [0, -4, 4, -8, 8].flatMap((shift) =>
            [1.5, 0, -1.5, -3].map((edge) => {
              const position = Math.min(fraction, Math.max(0, 1 - 3 / length)) + shift / Math.max(1, length);
              const along = pointAlong(hole.path, Math.max(0.05, Math.min(0.98, position)));
              const offset = Math.max(2, hole.fairwayWidth / 2 + edge);
              const p = {
                x: along.x + Math.cos(along.heading) * offset * side,
                z: along.z - Math.sin(along.heading) * offset * side,
              };
              const inward = {
                x: p.x - Math.cos(along.heading) * side * 10 - Math.sin(along.heading) * 12,
                z: p.z + Math.sin(along.heading) * side * 10 - Math.cos(along.heading) * 12,
              };
              const angle = headingTo(p, inward);
              const a = { x: p.x + Math.cos(angle) * 4, z: p.z - Math.sin(angle) * 4 };
              const b = { x: p.x - Math.cos(angle) * 4, z: p.z + Math.sin(angle) * 4 };
              const trees = hole.trees.filter((tree) => segmentDistance(tree, a, b) < tree.scale * 1.6).length;
              const water = [a, p, b].some((q) => hole.water.some((w) => inWater(q, w, 1)));
              return { along, p, inward, water, score: trees * 10 + Math.abs(shift) * 0.1 + Math.abs(1.5 - edge) * 0.3 };
            }),
          );
          const chosen = candidates.filter((c) => !c.water).sort((a, b) => a.score - b.score)[0];
          if (!chosen) continue;
          const { along, p } = chosen;
          // Angle each wall inward and toward players coming down the fairway.
          const inward = {
            x: p.x - Math.cos(along.heading) * side * 10 - Math.sin(along.heading) * 12,
            z: p.z + Math.sin(along.heading) * side * 10 - Math.cos(along.heading) * 12,
          };
          const i = index++ % wallTextures.length;
          panel(wallTextures[i], 8, 2, p, 1.05, inward);
          used.push(wallAds[i].id);
        }
      }
    }

    if (disposed) {
      clear();
      return;
    }
    trackAds("impression", used);
  }).catch(() => {
    // The game remains playable if sponsor ads cannot be loaded.
  });

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      clear();
    },
  };
}
