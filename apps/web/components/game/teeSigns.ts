import * as THREE from "three";
import { headingTo, teeOf, type Hole } from "@/lib/game/holes";
import { BASE_SKILL, type PlayerSkill } from "@/lib/game/skills";
import { loadGameAds, shuffledAds, trackAds } from "@/lib/game/adsClient";
import { makeTexture } from "./sponsorAds";
import { createHoleTeeSign } from "./holeTeeSign";
import { subscribeDistanceUnit } from "@/lib/game/units";
import { sponsorUrl, type SignInfo } from "./signHover";
import { terrainHeight } from "@/lib/game/terrain";

export function createTeeSigns(scene: THREE.Object3D, hole: Hole) {
  const group = new THREE.Group();
  group.name = "tee-signs";
  scene.add(group);
  let disposed = false;

  const tee = teeOf(hole);
  const heading = hole.path.length > 1 ? headingTo(tee, hole.path[1]) : 0;
  const viewer = { x: tee.x - Math.sin(heading) * 7, z: tee.z - Math.cos(heading) * 7 };
  const backing = new THREE.MeshStandardMaterial({ color: "#303630", roughness: 0.8 });
  const post = new THREE.MeshStandardMaterial({ color: "#5b4632", roughness: 0.9 });

  function textTexture(lines: { text: string; size: number; color?: string }[], background: string, accent: string) {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, canvas.width, 24);
    ctx.fillRect(0, canvas.height - 24, canvas.width, 24);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((line, i) => {
      ctx.fillStyle = line.color ?? "#f4f1ea";
      ctx.font = `800 ${line.size}px Arial, sans-serif`;
      ctx.fillText(line.text, 512, 256 + (i - (lines.length - 1) / 2) * 132, 940);
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }

  function sign(texture: THREE.Texture, right: number, forward: number, sponsor = false) {
    const width = 1.6, height = 0.8, y = 0.8;
    const x = tee.x + Math.cos(heading) * right + Math.sin(heading) * forward;
    const z = tee.z - Math.sin(heading) * right + Math.cos(heading) * forward;
    const holder = new THREE.Group();
    holder.position.set(x, y + terrainHeight(hole, { x, z }), -z);
    holder.rotation.y = Math.atan2(viewer.x - x, -(viewer.z - z));
    const material = new THREE.MeshBasicMaterial({ map: texture });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    front.position.z = 0.045;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    back.rotation.y = Math.PI;
    back.position.z = -0.045;
    const base = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, height + 0.08, 0.07), backing);
    holder.add(base, front, back);
    for (const side of [-1, 1]) {
      const support = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 0.08), post);
      support.position.set(side * 0.6, -y + 0.6, -0.08);
      holder.add(support);
    }
    const info: SignInfo = sponsor
      ? { material, label: "Sponsor My Disc Golf", url: "/sponsors", sponsor: true }
      : { material, label: "Player information" };
    holder.userData.sign = info;
    group.add(holder);
    return material;
  }

  function playerTexture(skill: PlayerSkill) {
    return textTexture([
      { text: skill.name, size: 112, color: "#17232e" },
      { text: skill.pdgaNumber ? `PDGA #${skill.pdgaNumber}` : "PDGA: N/A", size: 84, color: "#17232e" },
      { text: `Rating ${skill.rating}`, size: 84, color: "#17232e" },
    ], "#f4f1ea", "#243b53");
  }

  let playerKey = "";
  const player = sign(playerTexture(BASE_SKILL), 2.4, 4.2);
  let holeSign = createHoleTeeSign(hole);
  group.add(holeSign);
  const unsubscribeUnits = subscribeDistanceUnit(() => {
    const materials = new Set<THREE.Material>();
    holeSign.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        materials.add(object.material as THREE.Material);
      }
    });
    materials.forEach((material) => {
      (material as THREE.MeshBasicMaterial).map?.dispose();
      material.dispose();
    });
    group.remove(holeSign);
    holeSign = createHoleTeeSign(hole);
    group.add(holeSign);
  });
  const positions = [[-3.7, 3.8], [4.6, 4.2], [-6.0, 4.2], [-3.6, 10], [4.0, 10]];
  const sponsors = positions.map(([right, forward], i) => sign(textTexture([
    { text: "SPONSOR MY", size: 104, color: i % 2 ? "#243b53" : "#3dff6e" },
    { text: "DISC GOLF", size: 120, color: i % 2 ? "#17232e" : "#f4f1ea" },
    { text: "Tee sponsor", size: 64, color: i % 2 ? "#17232e" : "#f4f1ea" },
  ], i % 2 ? "#e8dfc5" : "#17232e", i % 2 ? "#243b53" : "#3dff6e"), right, forward, true));

  void loadGameAds().then(async (ads) => {
    if (disposed) return;
    const teeAds = shuffledAds(ads, "tee").slice(0, sponsors.length);
    const textures = await Promise.all(teeAds.map((ad) => makeTexture(ad, "Tee sponsor", 2)));
    if (disposed) {
      textures.forEach((texture) => texture.dispose());
      return;
    }
    textures.forEach((texture, i) => {
      sponsors[i].map?.dispose();
      sponsors[i].map = texture;
      sponsors[i].needsUpdate = true;
      group.traverse((object) => {
        const info = object.userData.sign as SignInfo | undefined;
        if (info?.material === sponsors[i]) {
          info.label = teeAds[i].business;
          info.url = sponsorUrl(teeAds[i].website);
          info.adId = teeAds[i].id;
        }
      });
    });
    trackAds("impression", teeAds.map((ad) => ad.id));
  }).catch(() => {
    // Keep the default signs if sponsor ads cannot be loaded.
  });

  return {
    update(skill: PlayerSkill = BASE_SKILL) {
      const key = `${skill.name}|${skill.pdgaNumber ?? ""}|${skill.rating}`;
      if (key === playerKey) return;
      playerKey = key;
      player.map?.dispose();
      player.map = playerTexture(skill);
      player.needsUpdate = true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribeUnits();
      const materials = new Set<THREE.Material>();
      const textures = new Set<THREE.Texture>();
      group.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const list = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of list) {
            materials.add(material);
            const map = (material as THREE.MeshBasicMaterial).map;
            if (map) textures.add(map);
          }
        }
      });
      materials.forEach((material) => material.dispose());
      textures.forEach((texture) => texture.dispose());
      scene.remove(group);
    },
  };
}
