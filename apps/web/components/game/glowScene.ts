import * as THREE from "three";
import { GLOW_EVENT, glowMode, type GlowMode } from "@/lib/game/glow";
import { basketOf, distance, headingTo, holeLength, inWater, pathDistance, pointAlong, teeOf, type Hole, type Point } from "@/lib/game/holes";
import { mandoGates } from "@/lib/game/mandos";
import { terrainHeight } from "@/lib/game/terrain";
import { weatherFor } from "@/lib/game/weather";
import type { SceneState } from "./gameScene";
import { createDaylightScene } from "./daylightScene";
import { createSkyDrag } from "./skyDrag";

const skyFog = (c: THREE.Color) => new THREE.Color().setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace);
const NIGHT_ZENITH = new THREE.Color(0x0b1430);
const NIGHT_HORIZON = new THREE.Color(0x2a3a66);
const FLASH = new THREE.Color(0xdfe8ff);
const UV_TIME = 1.6;

function haloTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.25, "rgba(255,255,255,0.45)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Night glow golf: glowing discs, a lit basket, and glow guides along the fairway. */
export function createGlowScene({ scene, hole, sky, sun, disc, basket, beacon, trail, canvas, resetWeather, flash }: {
  scene: THREE.Scene; hole: Hole; sky: THREE.Mesh; sun: THREE.DirectionalLight; disc: THREE.Group;
  basket: THREE.Object3D; beacon: THREE.Object3D; trail: THREE.Line; canvas: HTMLCanvasElement; resetWeather: () => void; flash: () => number;
}) {
  const parent = canvas.parentElement;
  const skyMat = sky.material as THREE.ShaderMaterial;
  const uniforms = skyMat.uniforms;
  uniforms.cloudsOn = { value: 1 };
  skyMat.fragmentShader = "uniform float cloudsOn;\n" + skyMat.fragmentShader.replace("clouds * 0.35", "clouds * 0.35 * cloudsOn");
  const fog = scene.fog as THREE.Fog;
  const hemi = scene.children.find((c): c is THREE.HemisphereLight => c instanceof THREE.HemisphereLight);
  const day = { sun: sun.color.clone(), hemi: hemi?.color.clone(), ground: hemi?.groundColor.clone(), trail: (trail.material as THREE.LineBasicMaterial).color.clone() };
  const daylight = createDaylightScene({ scene, hole, sky, sun, canvas, flash });
  let skyDrag: ReturnType<typeof createSkyDrag> | null = null;
  const halo = haloTexture();
  const root = new THREE.Group();
  root.name = "glow-golf";
  root.visible = false;
  scene.add(root);
  const sprite = (color: THREE.ColorRepresentation, size: number, opacity = 0.8) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    s.scale.setScalar(size);
    return s;
  };
  const glowMat = (color: THREE.ColorRepresentation) => new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false });

  // Stars and moon follow the camera.
  const heavens = new THREE.Group();
  const stars: number[] = [];
  for (let i = 0; i < 700; i++) {
    const a = Math.random() * Math.PI * 2, y = 0.05 + Math.random() * 0.95, r = Math.sqrt(1 - y * y);
    stars.push(Math.cos(a) * r * 600, y * 600, Math.sin(a) * r * 600);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(stars, 3));
  const starField = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.6, sizeAttenuation: false, fog: false, toneMapped: false }));
  starField.frustumCulled = false;
  const moon = new THREE.Mesh(new THREE.CircleGeometry(12, 32), glowMat(0xf4f1dc));
  const moonAt = headingTo(teeOf(hole), basketOf(hole)) + 0.2;
  moon.position.set(Math.sin(moonAt) * 540, 150, -Math.cos(moonAt) * 540);
  moon.lookAt(0, 0, 0);
  const moonHalo = sprite(0x9fb4ff, 90, 0.35);
  moonHalo.position.copy(moon.position).multiplyScalar(1.05);
  heavens.add(starField, moon, moonHalo);
  for (const o of heavens.children) o.renderOrder = 1;
  root.add(heavens);
  skyDrag = createSkyDrag({ canvas, moon, daylight });

  // Glow sticks along both edges of the fairway.
  const length = holeLength(hole);
  const guides: { p: Point; color: THREE.Color }[] = [];
  const tee = teeOf(hole), pin = basketOf(hole);
  const count = Math.max(4, Math.round(length / 9));
  for (let i = 1; i < count; i++) {
    const at = pointAlong(hole.path, i / count);
    for (const side of [-1, 1]) {
      const o = side * hole.fairwayWidth / 2;
      const p = { x: at.x + Math.cos(at.heading) * o, z: at.z - Math.sin(at.heading) * o };
      if (hole.water.some((w) => inWater(p, w, 0.5)) || pathDistance(p, hole.path) < hole.fairwayWidth / 2 - 0.5) continue;
      if (distance(p, tee) < 4 || distance(p, pin) < 3) continue;
      guides.push({ p, color: new THREE.Color(side < 0 ? 0x3dffb0 : 0xff4fd8) });
    }
  }
  const sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8).translate(0, 0.35, 0), glowMat(0xffffff), Math.max(1, guides.length));
  const haloPos: number[] = [], haloCol: number[] = [];
  const m4 = new THREE.Matrix4();
  guides.forEach((g, i) => {
    const y = terrainHeight(hole, g.p);
    sticks.setMatrixAt(i, m4.makeTranslation(g.p.x, y, -g.p.z));
    sticks.setColorAt(i, g.color);
    haloPos.push(g.p.x, y + 0.4, -g.p.z);
    haloCol.push(g.color.r, g.color.g, g.color.b);
  });
  sticks.count = guides.length;
  sticks.raycast = () => {};
  const guideGeo = new THREE.BufferGeometry();
  guideGeo.setAttribute("position", new THREE.Float32BufferAttribute(haloPos, 3));
  guideGeo.setAttribute("color", new THREE.Float32BufferAttribute(haloCol, 3));
  const guideHalos = new THREE.Points(guideGeo, new THREE.PointsMaterial({ map: halo, size: 2.2, vertexColors: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  root.add(sticks, guideHalos);
  for (const g of mandoGates(hole)) for (const m of g.markers) {
    const s = sprite(0xff8a1a, 4, 0.45);
    s.position.set(m.x, terrainHeight(hole, m) + 3.4, -m.z);
    root.add(s);
  }

  // Basket light.
  const lamp = new THREE.Group();
  const lampMat = glowMat(0x7dff5a);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), lampMat);
  bulb.position.y = 1.33;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.012, 8, 48).rotateX(Math.PI / 2), lampMat);
  band.position.y = 1.2;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.01, 8, 48).rotateX(Math.PI / 2), lampMat);
  rim.position.y = 0.72;
  const lampLight = new THREE.PointLight(0x7dff5a, 6, 14, 1.6);
  lampLight.position.y = 1.05;
  const lampHalo = sprite(0x7dff5a, 2.4, 0.7);
  lampHalo.position.y = 1.1;
  lamp.add(bulb, band, rim, lampLight, lampHalo);
  lamp.visible = false;
  basket.add(lamp);

  // Disc glow.
  const discMesh = disc.children[0]?.children[0] as THREE.Mesh | undefined;
  const discMat = discMesh?.material as THREE.MeshPhysicalMaterial | undefined;
  const discHalo = sprite(0x7dff5a, 1.8, 0.6);
  const discLight = new THREE.PointLight(0x7dff5a, 1.5, 6, 1.5);
  const playerLight = new THREE.PointLight(0xbfd0ff, 2.2, 9, 1.4);
  root.add(discHalo, discLight, playerLight);

  // UV flashlight.
  const uv = new THREE.Group();
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.22, 12), new THREE.MeshStandardMaterial({ color: 0x555566, emissive: 0x2a2240 }));
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.033, 16).rotateX(Math.PI / 2), glowMat(0xb48cff));
  lens.position.y = -0.111;
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 24, 1, true).translate(0, -0.385, 0), new THREE.MeshBasicMaterial({ color: 0x8a4dff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  const uvLight = new THREE.PointLight(0x8a4dff, 3, 3, 1.5);
  uvLight.position.y = -0.4;
  uv.add(torch, lens, beam);
  uv.scale.setScalar(1.5);
  uv.visible = false;
  uvLight.intensity = 0;
  root.add(uv, uvLight);

  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("data-uv-light", "");
  button.className = "cursor-pointer whitespace-nowrap rounded-full border border-[#a77bff] bg-desk/90 px-3 py-1.5 text-xs font-semibold text-[#c9adff] shadow-lg hover:bg-[#a77bff] hover:text-desk focus-visible:outline-2 focus-visible:outline-neon";
  button.title = "Shine a UV light on your disc to make it glow brighter";
  button.hidden = true;
  (parent?.querySelector("[data-camera-tilt]") ?? parent)?.appendChild(button);

  let mode: GlowMode = "off";
  let charge = 0.55;
  let uvTime = -1;
  let color = "";
  const glowColor = new THREE.Color();
  const dimmed = new Map<THREE.Material, number>();
  const lit = new Set<THREE.MeshStandardMaterial>();
  const lightUp = (m: THREE.MeshStandardMaterial, strength: number) => {
    if (lit.has(m)) return;
    lit.add(m);
    m.emissive.copy(m.color);
    m.emissiveMap = m.map;
    m.emissiveIntensity = strength;
    m.needsUpdate = true;
  };
  let scan = 0;
  const bagDiscs = () => (scene.getObjectByName("disc-bag")?.userData.discs ?? []) as THREE.Mesh[];

  function dimSigns(on: boolean) {
    if (!on) {
      dimmed.forEach((v, m) => {
        if (m instanceof THREE.MeshBasicMaterial) m.color.setScalar(v);
        else (m as THREE.MeshStandardMaterial).envMapIntensity = v;
      });
      dimmed.clear();
      lit.forEach((m) => { m.emissive.set(0); m.emissiveMap = null; m.emissiveIntensity = 1; m.needsUpdate = true; });
      lit.clear();
      return;
    }
    for (const d of bagDiscs()) lightUp(d.material as THREE.MeshStandardMaterial, 0.9);
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || Array.isArray(m) || dimmed.has(m) || m === discMat) return;
      if (m.userData.mando) lightUp(m as THREE.MeshStandardMaterial, 0.8);
      else if (m instanceof THREE.MeshBasicMaterial && m.map && m.toneMapped) { dimmed.set(m, m.color.r); m.color.setScalar(m.color.r * 0.12); }
      else if (m instanceof THREE.MeshStandardMaterial && m.envMap) { dimmed.set(m, m.envMapIntensity); m.envMapIntensity *= 0.15; }
    });
  }

  function apply() {
    const forced = canvas.getAttribute("data-lightning-replay") ?? (canvas.hasAttribute("data-animal-replay") ? "off" : null);
    const next = forced ? (forced === "glow" || forced === "white" ? forced : "off") : glowMode();
    if (next === mode) return;
    const was = mode;
    mode = next;
    const on = mode !== "off";
    root.visible = lamp.visible = on;
    beacon.visible = !on;
    uniforms.cloudsOn.value = on ? 0.04 : 1;
    if (on) {
      daylight.release();
      const c = mode === "white" ? 0xffffff : 0x7dff5a;
      lampMat.color.set(c);
      lampLight.color.set(c);
      lampLight.intensity = mode === "white" ? 9 : 6;
      lampHalo.material.color.set(c);
      band.visible = rim.visible = mode === "glow";
      sun.color.set(0x8fa6ff);
      hemi?.color.set(0x6f86c9);
      hemi?.groundColor.set(0x1a2233);
      if (discMat) { discMat.emissiveMap = discMat.map; discMat.envMapIntensity = 0.03; discMat.needsUpdate = true; }
      color = "";
      dimSigns(true);
    } else if (was !== "off") {
      sun.color.copy(day.sun);
      if (hemi && day.hemi && day.ground) { hemi.color.copy(day.hemi); hemi.groundColor.copy(day.ground); }
      if (discMat) { discMat.emissive.set(0); discMat.emissiveMap = null; discMat.emissiveIntensity = 1; discMat.envMapIntensity = 0.2; discMat.needsUpdate = true; }
      (trail.material as THREE.LineBasicMaterial).color.copy(day.trail);
      dimSigns(false);
      resetWeather();
      color = "";
      uvTime = -1;
      uv.visible = false;
      uvLight.intensity = 0;
    }
  }
  const chargeDisc = () => { if (uvTime < 0) uvTime = 0; };
  button.addEventListener("click", chargeDisc);
  window.addEventListener(GLOW_EVENT, apply);
  apply();

  return {
    update(delta: number, camera: THREE.Camera, state: SceneState, flying: boolean, player: THREE.Vector3 | null) {
      const on = mode !== "off";
      const ready = on && !flying && Boolean(state.settings && !state.settings.needsDisc) && disc.visible && state.camera !== "overview" && !parent?.hasAttribute("data-exploring") && !parent?.querySelector("[data-game=result]");
      button.hidden = !ready;
      skyDrag?.frame(camera);
      if (!on) {
        daylight.update(delta, state.camera === "overview");
        skyDrag?.holdMoon(skyDrag.moonDir());
        return;
      }
      const kind = weatherFor(hole.id)?.kind ?? "clear";
      const flash = kind === "storm" && hemi && canvas.clientWidth > 0 ? Math.max(0, (hemi.intensity - 1.19) / 1.8) : 0;
      (uniforms.zenith.value as THREE.Color).copy(NIGHT_ZENITH).lerp(FLASH, flash * 0.5);
      (uniforms.horizon.value as THREE.Color).copy(NIGHT_HORIZON).lerp(FLASH, flash * 0.4);
      (uniforms.ground.value as THREE.Color).copy(uniforms.horizon.value as THREE.Color);
      fog.color.copy(skyFog(uniforms.horizon.value as THREE.Color));
      sun.intensity = kind === "clear" ? 0.35 : 0.15;
      if (hemi) hemi.intensity = 0.45 + flash * 1.8;
      heavens.visible = kind === "clear";
      heavens.position.copy(camera.position);
      const high = state.camera === "overview";
      if (high && hemi) hemi.intensity += 0.6;
      guideHalos.material.size = high ? Math.max(2.2, camera.position.y * 0.035) : 2.2;
      if ((scan -= delta) <= 0) { scan = 2; dimSigns(true); }

      const key = state.settings?.dye?.base ?? state.color;
      if (key !== color) {
        color = key;
        glowColor.set(key);
        const dark = glowColor.r * 0.2126 + glowColor.g * 0.7152 + glowColor.b * 0.0722 < 0.12;
        glowColor.lerp(new THREE.Color(0x9dff7a), dark ? 0.7 : 0.35);
        if (discMat && Boolean(discMat.emissiveMap) === dark) { discMat.emissiveMap = dark ? null : discMat.map; discMat.needsUpdate = true; }
        discHalo.material.color.copy(glowColor);
        discLight.color.copy(glowColor);
        (trail.material as THREE.LineBasicMaterial).color.copy(glowColor);
      }
      if (uvTime >= 0) {
        uvTime += delta;
        charge = Math.min(1, charge + delta / (UV_TIME * 0.8));
        if (uvTime >= UV_TIME || flying) uvTime = -1;
      } else charge = Math.max(0.35, charge - delta / 120);
      const shown = disc.visible && Boolean(disc.children[0]?.visible);
      if (discMat) { discMat.emissive.copy(glowColor); discMat.emissiveIntensity = 0.2 + charge * 2.2; }
      discHalo.visible = shown;
      discHalo.position.copy(disc.position);
      discLight.position.copy(disc.position).y += 0.3;
      lampHalo.scale.setScalar(Math.max(2.4, camera.position.distanceTo(basket.position) * 0.06));
      const far = camera.position.distanceTo(disc.position);
      discHalo.scale.setScalar(Math.max(1.2, far * 0.05) * (0.7 + charge * 0.6) * Math.max(0.6, disc.scale.x));
      discHalo.material.opacity = 0.25 + charge * 0.5;
      discLight.intensity = shown ? 0.6 + charge * 1.8 : 0;
      uv.visible = uvTime >= 0 && shown;
      uvLight.intensity = uv.visible ? 3 : 0;
      uvLight.position.copy(disc.position).y += 0.25;
      if (uv.visible) {
        uv.position.copy(disc.position).y += 0.95;
        uv.rotation.set(Math.sin(uvTime * 9) * 0.12, 0, Math.cos(uvTime * 7) * 0.12);
      }
      playerLight.intensity = player ? 2.2 : 0;
      if (player) playerLight.position.copy(player).y += 2.6;
      const label = uvTime >= 0 ? "UV charging…" : charge > 0.95 ? "Disc glowing ✓" : `🔦 UV light · ${Math.round(charge * 100)}%`;
      if (button.textContent !== label) button.textContent = label;
    },
    dispose() {
      skyDrag?.dispose();
      window.removeEventListener(GLOW_EVENT, apply);
      button.remove();
      scene.remove(root);
      basket.remove(lamp);
      for (const g of [root, lamp]) g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!(o instanceof THREE.Sprite)) m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      sticks.dispose();
      halo.dispose();
    },
  };
}
