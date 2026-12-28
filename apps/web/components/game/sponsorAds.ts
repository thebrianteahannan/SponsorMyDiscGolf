import * as THREE from "three";
import type { Hole, Point } from "@/lib/game/holes";
import { sponsorSigns } from "@/lib/game/sponsorSigns";
import type { PublicAd } from "@/lib/game/ads";
import { loadGameAds, shuffledAds, trackAds } from "@/lib/game/adsClient";
import { sponsorUrl, type SignInfo } from "./signHover";
import { terrainHeight } from "@/lib/game/terrain";

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, size: number, weight = "bold") {
  let current = size;
  do {
    ctx.font = `${weight} ${current}px Arial, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    current -= 2;
  } while (current > 16);
}

export async function makeTexture(ad: PublicAd, label: string, aspect: number) {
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
    scene.remove(group);
  }

  function face(object: THREE.Object3D, from: Point, toward: Point) {
    object.rotation.y = Math.atan2(toward.x - from.x, -(toward.z - from.z));
  }

  function panel(texture: THREE.Texture, width: number, height: number, p: Point, y: number, toward: Point, ad: PublicAd) {
    const holder = new THREE.Group();
    holder.position.set(p.x, y + terrainHeight(hole, p), -p.z);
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
    holder.userData.sign = {
      material: front.material,
      label: ad.business,
      url: ad.id.startsWith("default-") ? "/sponsors" : sponsorUrl(ad.website),
      adId: ad.id.startsWith("default-") ? undefined : ad.id,
      sponsor: true,
    } satisfies SignInfo;
    group.add(holder);
    return holder;
  }

  void loadGameAds().then(async (ads) => {
    if (disposed) return;
    const signs = sponsorSigns(hole);
    const placementAds = (placement: "basket" | "ob"): PublicAd[] => {
      const available = shuffledAds(ads, placement);
      return available.length ? available : [{
        id: `default-${placement}`,
        placement,
        business: "Sponsor My Disc Golf",
        message: "Advertise your business here",
        website: "",
        image: "",
        background: "#17232e",
        color: "#3dff6e",
      }];
    };
    const basketAds = placementAds("basket");
    const wallAds = placementAds("ob");
    const used: string[] = [];

    const basketAd = basketAds[0];
    const basketTexture = basketAd ? await makeTexture(basketAd, "Hole sponsor", 2) : null;
    if (basketTexture) textures.push(basketTexture);

    if (basketAd && basketTexture) {
      for (const s of signs.filter((s) => s.basket)) {
        panel(basketTexture, s.width, s.height, s.p, s.y, s.toward, basketAd).userData.basketAd = true;
      }
      used.push(basketAd.id);
    }

    if (wallAds.length) {
      const wallTextures = await Promise.all(wallAds.slice(0, 6).map((ad) => makeTexture(ad, "Out of bounds", 4)));
      textures.push(...wallTextures);
      signs.filter((s) => !s.basket).forEach((s, index) => {
        const i = index % wallTextures.length;
        panel(wallTextures[i], s.width, s.height, s.p, s.y, s.toward, wallAds[i]);
        used.push(wallAds[i].id);
      });
    }

    if (disposed) {
      clear();
      return;
    }
    trackAds("impression", used.filter((id) => !id.startsWith("default-")));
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
