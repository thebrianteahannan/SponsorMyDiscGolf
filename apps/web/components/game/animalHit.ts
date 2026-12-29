import * as THREE from "three";
import { throwDuration } from "@/components/avatar/throwAnimation";
import { animalIcon, animalText, animalTitle, registerAnimals, type AnimalStrike } from "@/lib/game/animals";
import { basketOf, distance, randomGenerator, teeOf, type Hole } from "@/lib/game/holes";
import type { Frame, Simulation, ThrowSettings } from "@/lib/game/physics";
import { terrainHeight } from "@/lib/game/terrain";
import type { SceneState } from "./gameScene";
import { getThrowMode } from "./throwPlayback";
import type { Animal, createWildlife } from "./wildlife";

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const DURATION = 4.6;
const up = new THREE.Vector3(0, 1, 0);

function starTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffe14d";
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 12 : 30, a = i / 10 * Math.PI * 2 - Math.PI / 2;
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Detects discs hitting wildlife and plays the bonk animation. */
export function createAnimalHit(scene: THREE.Scene, canvas: HTMLCanvasElement, hole: Hole, disc: THREE.Group, wildlife: ReturnType<typeof createWildlife>) {
  const parent = canvas.parentElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const floor = (p: THREE.Vector3) => terrainHeight(hole, { x: p.x, z: -p.z });

  const unregister = registerAnimals(canvas, (sim: Simulation, settings: ThrowSettings) => {
    if (!wildlife.visible() || sim.frames.length < 3) return null;
    const start = sim.frames[0];
    const mode = getThrowMode({ lie: start, aim: settings.aim, preview: [], color: "", settings, camera: "player", wind: { x: 0, z: 0 } }, basketOf(hole), teeOf(hole));
    const windup = throwDuration(settings, mode);
    const end = Math.min(sim.frames.length - 1, sim.chainHit?.frame ?? Infinity, sim.basketHit?.frame ?? Infinity);
    let best: { a: Animal; frame: number } | null = null;
    for (const a of wildlife.animals) {
      if (!a.body.visible) continue;
      const reach = a.kind === "bird" ? 1.1 : Math.max(0.7, a.lift);
      for (let i = 1; i < (best?.frame ?? end); i++) {
        const f = sim.frames[i], g = sim.frames[i - 1];
        if (distance(start, f) < 3) continue;
        const p = wildlife.predict(a, windup + i * sim.dt / 1.35);
        if (Math.abs(p.x - f.x) > reach + 2 || Math.abs(p.z - f.z) > reach + 2) continue;
        // Closest approach along this step of the flight.
        const dx = f.x - g.x, dy = f.y - g.y, dz = f.z - g.z;
        const len = dx * dx + dy * dy + dz * dz || 1;
        const k = THREE.MathUtils.clamp(((p.x - g.x) * dx + (p.y - g.y) * dy + (p.z - g.z) * dz) / len, 0, 1);
        if (Math.hypot(g.x + dx * k - p.x, g.y + dy * k - p.y, g.z + dz * k - p.z) < reach) { best = { a, frame: i }; break; }
      }
    }
    if (!best) return null;
    const yaw = best.a.body.rotation.y;
    return { kind: best.a.kind, index: best.a.index, frame: best.frame, heading: -yaw };
  });

  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const bitGeo = new THREE.SphereGeometry(1, 6, 4);
  const bitMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  const bits = new THREE.InstancedMesh(bitGeo, bitMat, 28);
  bits.frustumCulled = false;
  bits.raycast = () => {};
  root.add(bits);
  const starTex = starTexture();
  const stars = Array.from({ length: 3 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, transparent: true, depthWrite: false, toneMapped: false }));
    s.scale.setScalar(0.28);
    root.add(s);
    return s;
  });
  const burst = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.7, 12), new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  root.add(burst);

  const banner = document.createElement("div");
  banner.setAttribute("role", "status");
  banner.setAttribute("data-lightning", "");
  banner.hidden = true;
  banner.style.cssText = "position:absolute;left:50%;top:max(12%, 96px);transform:translateX(-50%);z-index:24;pointer-events:none;text-align:center;width:max-content;max-width:calc(100% - 24px);box-sizing:border-box;padding:10px 22px;border-radius:16px;background:rgba(30,22,10,.86);border:1px solid rgba(255,200,90,.9);box-shadow:0 0 24px rgba(255,190,80,.35);";
  const title = document.createElement("div");
  title.style.cssText = "font-size:clamp(22px,3.8vw,42px);font-weight:900;letter-spacing:.03em;line-height:1.1;color:#ffc94d;";
  const subtitle = document.createElement("div");
  subtitle.style.cssText = "font-size:14px;font-weight:600;color:#fff;margin-top:4px;";
  banner.append(title, subtitle);
  parent?.append(banner);

  let tracked: Simulation | null = null;
  let animal: Animal | null = null;
  let approach = 0;
  let total = 1;
  let active = false;
  let t = 0;
  let bitsV: THREE.Vector3[] = [];
  const from = new THREE.Vector3(), impact = new THREE.Vector3(), ground = new THREE.Vector3();
  const view = new THREE.Vector3(), focus = new THREE.Vector3(), knock = new THREE.Vector3(), land = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const lift = () => animal?.lift ?? 0;

  function track(sim: Simulation, state: SceneState) {
    untrack();
    const hit = sim.animal!;
    const pool = wildlife.animals.filter((a) => a.kind === hit.kind);
    animal = pool[hit.index] ?? pool[0] ?? null;
    tracked = sim;
    if (!animal) return;
    const f = sim.frames[hit.frame];
    impact.set(f.x, Math.max(f.y, terrainHeight(hole, f) + lift()), -f.z);
    wildlife.hold(animal);
    from.copy(animal.body.position);
    from.y += lift();
    if (canvas.hasAttribute("data-animal-replay")) {
      from.set(impact.x - Math.sin(hit.heading) * 6, impact.y, impact.z + Math.cos(hit.heading) * 6);
      if (animal.kind === "squirrel") from.y = floor(from) + lift();
    }
    approach = 0;
    total = throwDuration(state.settings, getThrowMode(state, basketOf(hole), teeOf(hole))) + hit.frame * sim.dt / 1.35;
  }

  function untrack() {
    if (animal) wildlife.release(animal);
    animal = null;
    tracked = null;
  }

  function pose(center: THREE.Vector3, yaw: number, pitch = 0, roll = 0) {
    if (!animal) return;
    animal.body.position.set(center.x, center.y - lift(), center.z);
    animal.body.rotation.set(pitch, yaw, roll, "YXZ");
  }
  function flap(time: number, speed = 14) {
    if (animal?.wings) {
      const w = Math.sin(time * speed) * 0.8;
      animal.wings[0].rotation.z = -w;
      animal.wings[1].rotation.z = w;
    }
    if (animal?.tail) animal.tail.rotation.x = Math.sin(time * 10) * 0.3;
  }

  function chooseView(aim: number) {
    const a = aim * Math.PI / 180;
    const options = [1.1, -1.1, 1.8, -1.8, 0.4, -0.4, 2.6, -2.6].map((o) => new THREE.Vector3(-Math.sin(a + o), 0, Math.cos(a + o)));
    const score = (d: THREE.Vector3) => [0.4, 0.7, 1].reduce((s, k) => {
      const p = impact.clone().addScaledVector(d, 4.5 * k);
      return s + (hole.trees.some((tr) => Math.hypot(tr.x - p.x, tr.z + p.z) < 2.5) ? 3 : 0) + Math.max(0, floor(p) - impact.y);
    }, 0);
    view.copy(options.reduce((best, d) => score(d) < score(best) - 0.5 ? d : best));
  }

  function start(sim: Simulation, state: SceneState, hit: AnimalStrike) {
    active = true;
    t = 0;
    const rand = randomGenerator(hit.frame * 17 + hit.index + 3);
    ground.set(hit.rest.x, terrainHeight(hole, hit.rest) + 0.08, -hit.rest.z);
    chooseView(state.aim);
    const f = sim.frames[hit.frame];
    knock.set(Math.sin(f.heading), 0, -Math.cos(f.heading));
    land.copy(impact).addScaledVector(knock, 1.6);
    land.y = floor(land) + (hit.kind === "bird" ? 0.25 : lift());
    focus.copy(impact);
    bitMat.color.set(animal?.color ?? "#888888");
    bitsV = Array.from({ length: 28 }, () => new THREE.Vector3(rand() - 0.5, rand() * 0.8, rand() - 0.5).normalize().multiplyScalar(1 + rand() * 2));
    root.visible = true;
    banner.hidden = false;
    const name = animal?.species;
    title.textContent = `${animalIcon(hit.kind)} ${name ? `${name.toUpperCase()} BONK!` : animalTitle(hit.kind)}`;
    subtitle.textContent = name ? `You bonked a ${name}! It's a little dazed but fine. Play your disc where it dropped.` : animalText(hit.kind);
    parent?.dispatchEvent(new CustomEvent("smdg:animal", { detail: hit.kind }));
  }

  function stop() {
    active = false;
    root.visible = false;
    banner.hidden = true;
    disc.position.copy(ground);
    disc.rotation.set(0, 0, 0, "YXZ");
    untrack();
  }

  return {
    active: () => active,
    cut: () => active && t < 0.1,
    /** Guides the animal into the disc's path while the throw plays. */
    follow(animation: { sim: Simulation; elapsed: number } | null, state: SceneState, delta: number, time: number) {
      if (active) return;
      if (!animation?.sim.animal) { if (tracked) untrack(); return; }
      if (tracked !== animation.sim) track(animation.sim, state);
      if (!animal) return;
      approach += delta;
      const k = Math.min(1, approach / total);
      const p = from.clone().lerp(impact, k);
      if (animal.kind === "squirrel") p.y = Math.max(floor(p) + lift(), p.y) + Math.abs(Math.sin(time * 14)) * 0.08 * (1 - k);
      const d = impact.clone().sub(from);
      pose(p, Math.atan2(-d.x, -d.z));
      flap(time);
    },
    update(animation: { sim: Simulation; elapsed: number }, state: SceneState, delta: number, desired: THREE.Vector3, look: THREE.Vector3, aspect: number, done: () => void): Frame | null {
      const hit = animation.sim.animal;
      if (!hit) return null;
      if (!active) {
        if (tracked !== animation.sim) track(animation.sim, state);
        start(animation.sim, state, hit);
      }
      t += delta;
      if (t >= DURATION) { stop(); done(); return null; }

      const bird = hit.kind === "bird";
      const body = new THREE.Vector3();
      const faceCam = Math.atan2(-view.x, -view.z);
      const away = view.clone().applyAxisAngle(up, 1.9);
      if (t < 0.9) {
        const k = t / 0.9;
        body.lerpVectors(impact, land, k);
        body.y += Math.sin(k * Math.PI) * (bird ? 0.8 : 1.4);
        pose(body, faceCam + k * 6, calm ? 0 : k * Math.PI * 4, calm ? 0 : k * Math.PI * 2);
        flap(t, 30);
      } else if (t < 2.9) {
        body.copy(land);
        const shake = t > 2.3 ? Math.sin(t * 40) * 0.4 : Math.sin(t * 5) * 0.25;
        pose(body, faceCam + shake, bird ? -0.3 : 0.5, calm ? 0 : Math.sin(t * 6) * 0.2);
        flap(t, 6);
      } else {
        const k = (t - 2.9) / (DURATION - 2.9);
        body.copy(land).addScaledVector(away, k * k * (bird ? 14 : 9));
        body.y = floor(body) + (bird ? 0.25 + k * 9 : lift() + Math.abs(Math.sin(t * 16)) * 0.15);
        pose(body, Math.atan2(-away.x, -away.z), bird ? 0.4 : 0);
        flap(t, 22);
      }
      if (animal) {
        const base = animal?.size ?? (bird ? 1.8 : 2.2);
        const squash = t < 0.15 ? 1 - Math.sin(t / 0.15 * Math.PI) * 0.3 : 1;
        animal.body.scale.set(base * (2 - squash), base * squash, base * (2 - squash));
      }

      const fall = Math.min(1, t / 1.1);
      disc.position.lerpVectors(impact, ground, fall);
      disc.position.y = impact.y + (ground.y - impact.y) * fall * fall + Math.sin(fall * Math.PI) * 0.9;
      disc.rotation.set(fall < 1 ? t * 14 : 0, t * 10 * (1 - fall), fall < 1 ? t * 9 : 0, "YXZ");
      disc.scale.setScalar(1);

      burst.visible = t < 0.35;
      burst.position.copy(impact);
      burst.lookAt(impact.clone().add(view));
      burst.scale.setScalar(0.4 + t * 5);
      burst.material.opacity = 1 - t / 0.35;

      bits.visible = t < 2.6;
      bitsV.forEach((v, i) => {
        const drift = 1 - Math.exp(-t * 3);
        dummy.position.copy(impact).addScaledVector(v, drift * 0.6);
        dummy.position.x += Math.sin(t * 4 + i) * 0.15;
        dummy.position.y = Math.max(floor(dummy.position) + 0.02, dummy.position.y - t * (bird ? 0.7 : 1.4));
        dummy.rotation.set(t * 3 + i, i, t * 2);
        const s = 1 - smooth((t - (bird ? 1.8 : 0.5)) / 0.8);
        if (bird) dummy.scale.set(0.04 * s, 0.01 * s, 0.12 * s); else dummy.scale.set(0.03 * s, 0.015 * s, 0.06 * s);
        dummy.updateMatrix();
        bits.setMatrixAt(i, dummy.matrix);
      });
      bits.instanceMatrix.needsUpdate = true;

      stars.forEach((s, i) => {
        s.visible = t > 0.9 && t < 2.6;
        const a = t * 5 + i * Math.PI * 2 / 3;
        s.position.set(body.x + Math.cos(a) * 0.4, body.y + (bird ? 0.45 : 0.6), body.z + Math.sin(a) * 0.4);
      });

      const fade = 1 - smooth((t - (DURATION - 0.6)) / 0.6);
      const shown = Math.max(0, t - 0.3), pop = Math.min(1, shown / 0.25);
      banner.style.transform = `translateX(-50%) scale(${0.6 + 0.4 * pop + Math.sin(pop * Math.PI) * 0.12})`;
      banner.style.opacity = String(shown > 0 ? fade : 0);

      focus.lerp(t < 2.9 ? body : land, Math.min(1, delta * 8));
      const dist = 4.2 * (aspect < 1 ? 1.35 : 1);
      desired.copy(focus).addScaledVector(view.clone().applyAxisAngle(up, Math.sin(t * 0.5) * 0.3), dist);
      const base = floor(desired);
      desired.y = Math.max(focus.y + 0.8, base + 1);
      if (hole.canopy) desired.y = Math.min(desired.y, Math.max(base + 1, floor(focus) + hole.canopy.height - 0.45));
      look.copy(focus);
      look.y += 0.5;
      return { x: focus.x, y: focus.y, z: -focus.z, bank: 0, nose: 0, heading: 0 };
    },
    dispose() {
      unregister();
      if (active) stop();
      untrack();
      scene.remove(root);
      banner.remove();
      bitGeo.dispose(); bitMat.dispose(); bits.dispose(); starTex.dispose();
      stars.forEach((s) => s.material.dispose());
      burst.geometry.dispose(); burst.material.dispose();
    },
  };
}

/** Lets lightning strikes and animal hits share the scene's close-up slot. */
export function withAnimalHit(lightning: ReturnType<typeof import("./lightningStrike").createLightningStrike>, animal: ReturnType<typeof createAnimalHit>) {
  return {
    active: () => lightning.active() || animal.active(),
    cut: () => lightning.cut() || animal.cut(),
    tint: lightning.tint,
    frame: (sim: Simulation) => sim.lightning?.frame ?? sim.animal?.frame,
    follow: animal.follow,
    update: (...args: Parameters<typeof lightning.update>) => args[0].sim.animal ? animal.update(...args) : lightning.update(...args),
    dispose() { lightning.dispose(); animal.dispose(); },
  };
}
