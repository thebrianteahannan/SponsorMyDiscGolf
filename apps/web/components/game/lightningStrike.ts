import * as THREE from "three";
import type { createGameAvatar } from "@/components/avatar/gameAvatar";
import { createZappedAvatar } from "@/components/avatar/zappedAvatar";
import { randomGenerator, type Hole } from "@/lib/game/holes";
import { strikeText, strikeTitle, type Lightning } from "@/lib/game/lightning";
import type { Frame, Simulation } from "@/lib/game/physics";
import { terrainHeight } from "@/lib/game/terrain";
import type { SceneState } from "./gameScene";

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const DISC_TIME = 4.8;
const PLAYER_TIME = 6;

function puffTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.4, "rgba(255,255,255,0.5)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** The lightning strike animation shown over a throw. */
export function createLightningStrike(scene: THREE.Scene, canvas: HTMLCanvasElement, hole: Hole, disc: THREE.Group, avatar: ReturnType<typeof createGameAvatar>) {
  const parent = canvas.parentElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = new THREE.Group();
  root.name = "lightning-strike";
  root.visible = false;
  scene.add(root);
  const tex = puffTexture();
  const glow = (color: number, opacity = 1) => new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));

  const segGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false });
  const haloMat = new THREE.MeshBasicMaterial({ color: 0x7fb8ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const core = new THREE.InstancedMesh(segGeo, coreMat, 80);
  const halo = new THREE.InstancedMesh(segGeo, haloMat, 80);
  const arcs = new THREE.InstancedMesh(segGeo, coreMat, 60);
  for (const m of [core, halo, arcs]) { m.frustumCulled = false; m.raycast = () => {}; m.count = 0; root.add(m); }

  const flash = glow(0xcfe6ff);
  const ember = glow(0xff8a2a, 0.8);
  const light = new THREE.PointLight(0xbcd8ff, 0, 40, 1.2);
  root.add(flash, ember, light);

  const sparkGeo = new THREE.BoxGeometry(0.015, 0.015, 0.16);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff2a8, toneMapped: false, fog: false });
  const sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, 50);
  sparks.frustumCulled = false;
  sparks.raycast = () => {};
  root.add(sparks);
  const smoke = Array.from({ length: 18 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x8a8a8a, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    root.add(s);
    return s;
  });
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(0.8, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, color: 0x111111, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  root.add(scorch);

  const overlay = document.createElement("div");
  overlay.hidden = true;
  overlay.style.cssText = "position:absolute;inset:0;z-index:22;pointer-events:none;background:#e8f2ff;opacity:0;";
  const banner = document.createElement("div");
  banner.setAttribute("role", "status");
  banner.setAttribute("data-lightning", "");
  banner.hidden = true;
  banner.style.cssText = "position:absolute;left:50%;top:max(12%, 96px);transform:translateX(-50%);z-index:24;pointer-events:none;text-align:center;width:max-content;max-width:calc(100% - 24px);box-sizing:border-box;padding:10px 22px;border-radius:16px;background:rgba(12,16,40,.86);border:1px solid rgba(140,200,255,.9);box-shadow:0 0 30px rgba(120,180,255,.45);";
  const title = document.createElement("div");
  title.style.cssText = "font-size:clamp(22px,3.8vw,42px);font-weight:900;letter-spacing:.03em;line-height:1.1;color:#ffe14d;text-shadow:0 0 14px rgba(255,225,77,.6);";
  const subtitle = document.createElement("div");
  subtitle.style.cssText = "font-size:14px;font-weight:600;color:#fff;margin-top:4px;";
  banner.append(title, subtitle);
  parent?.append(overlay, banner);

  const dummy = new THREE.Object3D();
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3();
  function segment(mesh: THREE.InstancedMesh, i: number, a: THREE.Vector3, b: THREE.Vector3, r: number) {
    dir.subVectors(b, a);
    const len = dir.length();
    dummy.position.addVectors(a, b).multiplyScalar(0.5);
    dummy.quaternion.setFromUnitVectors(up, dir.normalize());
    dummy.scale.set(r, len, r);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  let strike: Lightning | null = null;
  let t = 0;
  let duration = 0;
  let rand = randomGenerator(1);
  let zapped: ReturnType<typeof createZappedAvatar> | null = null;
  let velocities: THREE.Vector3[] = [];
  const origin = new THREE.Vector3();
  const target = new THREE.Vector3();
  const ground = new THREE.Vector3();
  const view = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const discMat = (disc.children[0]?.children[0] as THREE.Mesh | undefined)?.material as THREE.MeshPhysicalMaterial | undefined;
  const heatColor = new THREE.Color();
  const discLook = { color: new THREE.Color(), emissive: new THREE.Color(), intensity: 1 };
  const floor = (p: THREE.Vector3) => terrainHeight(hole, { x: p.x, z: -p.z });

  function buildBolt() {
    let n = 0;
    const add = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      if (n >= 80) return;
      segment(core, n, a, b, r);
      segment(halo, n, a, b, r * 3);
      n++;
    };
    let prev = target;
    let height = 0;
    const across = new THREE.Vector3(-view.z, 0, view.x);
    for (let i = 0; i < 36; i++) {
      const step = 0.35 + i * 0.1;
      height += step;
      const sway = (rand() - 0.5) * step * 1.1 + Math.sin(i * 0.4) * height * 0.06;
      const next = target.clone().addScaledVector(across, sway).addScaledVector(view, -height * 0.15);
      next.y += height;
      add(prev, next, 0.03 + i * 0.004);
      if (i % 4 === 3 && i < 24) {
        let b = next;
        const side = rand() < 0.5 ? -1 : 1;
        for (let j = 0; j < 4; j++) {
          const c = b.clone().addScaledVector(across, side * step * (0.1 + rand() * 0.6));
          c.y -= step * (0.3 + rand() * 0.4);
          add(b, c, 0.015 + i * 0.001);
          b = c;
        }
      }
      prev = next;
    }
    core.count = halo.count = n;
    core.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true;
  }

  function buildArcs(center: THREE.Vector3, radius: number, height: number) {
    let n = 0;
    for (let i = 0; i < 6; i++) {
      const a = rand() * Math.PI * 2;
      let p = center.clone().add(new THREE.Vector3(Math.cos(a) * radius, (rand() - 0.5) * height, Math.sin(a) * radius));
      for (let j = 0; j < 5; j++) {
        const q = p.clone().add(new THREE.Vector3((rand() - 0.5) * radius, (rand() - 0.5) * radius, (rand() - 0.5) * radius));
        segment(arcs, n++, p, q, 0.012);
        p = q;
      }
    }
    arcs.count = n;
    arcs.instanceMatrix.needsUpdate = true;
  }

  function chooseView(aim: number, around: THREE.Vector3, dist: number) {
    const a = aim * Math.PI / 180;
    const options = [0.9, -0.9, 1.6, -1.6, 0.3, -0.3, 2.4, -2.4].map((o) => new THREE.Vector3(-Math.sin(a + o), 0, Math.cos(a + o)));
    const score = (d: THREE.Vector3) => {
      let s = 0;
      for (const k of [0.4, 0.7, 1]) {
        const p = around.clone().addScaledVector(d, dist * k);
        if (hole.trees.some((tr) => Math.hypot(tr.x - p.x, tr.z + p.z) < 2.5)) s += 3;
        s += Math.max(0, floor(p) - around.y);
      }
      return s;
    };
    view.copy(options.reduce((best, d) => score(d) < score(best) - 0.5 ? d : best));
  }

  function start(sim: Simulation, state: SceneState) {
    strike = sim.lightning!;
    t = 0;
    rand = randomGenerator(strike.frame * 31 + Math.round(strike.lie.x * 10) + 7);
    duration = strike.target === "player" ? PLAYER_TIME : DISC_TIME;
    if (discMat) { discLook.color.copy(discMat.color); discLook.emissive.copy(discMat.emissive); discLook.intensity = discMat.emissiveIntensity; }
    origin.copy(disc.position);
    if (strike.target === "player") {
      const body = avatar.body();
      const a = state.aim * Math.PI / 180;
      const home = body ? body.model.group.position.clone() : origin.clone();
      home.y = floor(home);
      chooseView(state.aim, home, 5);
      if (body) {
        body.release();
        // Turn toward the camera so the reaction is easy to see.
        const yaw = Math.atan2(-view.x, -view.z);
        zapped = createZappedAvatar(body.model, body.rig, home, yaw, calm);
        zapped.update(0, duration);
        target.copy(zapped.head()).add(new THREE.Vector3(0, 0.2, 0));
      } else target.copy(home).add(new THREE.Vector3(0, 1.8, 0));
      ground.set(strike.lie.x + Math.sin(a) * 0.8, 0, -(strike.lie.z + Math.cos(a) * 0.8));
      ground.y = floor(ground) + 0.08;
      focus.copy(home).add(new THREE.Vector3(0, 1.15, 0));
    } else {
      const f = sim.frames[strike.frame];
      origin.set(f.x, f.y, -f.z);
      target.copy(origin);
      ground.set(f.x, floor(origin) + 0.08, -f.z);
      chooseView(state.aim, origin, 5.2);
      focus.copy(origin);
      scorch.position.copy(ground).add(new THREE.Vector3(0, -0.04, 0));
    }
    velocities = Array.from({ length: 50 }, () => new THREE.Vector3(rand() - 0.5, rand() - 0.2, rand() - 0.5).normalize().multiplyScalar(2 + rand() * 4));
    buildBolt();
    root.visible = true;
    overlay.hidden = false;
    banner.hidden = false;
    title.textContent = `⚡ ${strikeTitle(strike.target)}`;
    subtitle.textContent = strikeText(strike.target);
    parent?.dispatchEvent(new CustomEvent("smdg:lightning"));
  }

  function stop() {
    if (!strike) return;
    zapped?.dispose();
    zapped = null;
    if (discMat) { discMat.color.copy(discLook.color); discMat.emissive.copy(discLook.emissive); discMat.emissiveIntensity = discLook.intensity; }
    strike = null;
    root.visible = false;
    light.intensity = 0;
    overlay.hidden = banner.hidden = true;
    disc.position.copy(ground);
    disc.rotation.set(0, 0, 0, "YXZ");
  }

  return {
    active: () => strike !== null,
    cut: () => strike !== null && t < 0.1,
    tint() {
      if (!discMat || strike?.target !== "disc") return;
      const heat = 1 - smooth((t - 1) / 3);
      discMat.emissive.copy(discLook.emissive).lerp(heatColor.set(t < 0.8 ? 0xbfe0ff : 0xff6a1a), heat);
      discMat.emissiveIntensity = THREE.MathUtils.lerp(discLook.intensity, 2, heat);
      discMat.color.copy(discLook.color).lerp(heatColor.set(0x333333), smooth((t - 0.8) / 1) * 0.6);
    },
    /** Runs the strike once the throw reaches it; returns true while it owns the scene. */
    update(animation: { sim: Simulation; elapsed: number }, state: SceneState, delta: number, desired: THREE.Vector3, look: THREE.Vector3, aspect: number, done: () => void): Frame | null {
      const l = animation.sim.lightning;
      if (!l) return null;
      if (!strike) {
        if (l.target === "disc" && animation.elapsed / animation.sim.dt < l.frame) return null;
        start(animation.sim, state);
      }
      t += delta;
      if (t >= duration) {
        stop();
        done();
        return null;
      }
      const player = l.target === "player";
      const boltOn = t < 0.8 && (calm || t < 0.35 || (t > 0.42 && t < 0.6) || t > 0.66);
      core.visible = halo.visible = boltOn;
      const burst = Math.max(0, 1 - t / 0.9);
      overlay.style.opacity = String((calm ? 0.12 : 0.35) * burst * (boltOn ? 1 : 0.4));
      light.position.copy(target).add(new THREE.Vector3(0, 1, 0));
      light.intensity = 25 * burst;

      let source: THREE.Vector3;
      if (player) {
        zapped?.update(t, duration);
        source = zapped ? zapped.head().add(new THREE.Vector3(0, 0.2, 0)) : target.clone();
        const k = smooth((t - 0.1) / 1.1);
        disc.position.lerpVectors(origin, ground, k);
        disc.position.y += Math.sin(k * Math.PI) * 1.6;
        disc.rotation.set(k < 1 ? t * 14 : 0, t * 9 * (1 - k), k < 1 ? t * 8 : 0, "YXZ");
        disc.scale.setScalar(0.8 + 0.2 * k);
      } else {
        const hang = 0.8, rise = 1.5, land = 2.9;
        const peak = origin.y + 1.4;
        if (t < hang) {
          disc.position.copy(origin).add(new THREE.Vector3(Math.sin(t * 80) * 0.04, Math.cos(t * 70) * 0.04, 0));
          disc.rotation.set(0.3, t * 20, 0.3, "YXZ");
        } else if (t < rise) {
          const k = (t - hang) / (rise - hang);
          disc.position.copy(origin);
          disc.position.y = origin.y + (peak - origin.y) * (1 - (1 - k) ** 2);
          disc.rotation.set(t * 16, t * 20, t * 11, "YXZ");
        } else if (t < land) {
          const k = (t - rise) / (land - rise);
          disc.position.copy(origin);
          disc.position.y = peak + (ground.y - peak) * k * k;
          disc.rotation.set(t * 12, t * 16, t * 9, "YXZ");
        } else {
          const k = t - land;
          disc.position.copy(ground);
          disc.position.y += Math.abs(Math.sin(k * 9)) * 0.35 * Math.max(0, 1 - k / 0.7);
          disc.rotation.set(Math.sin(k * 20) * 0.15 * Math.max(0, 1 - k), 0, 0, "YXZ");
        }
        disc.scale.setScalar(1);
        source = disc.position.clone();
        focus.lerp(source, Math.min(1, delta * 10));
      }

      const charged = t < (player ? 1.3 : 1.1);
      arcs.visible = charged;
      if (charged) buildArcs(player ? focus : source, player ? 0.45 : 0.35, player ? 1.6 : 0.3);
      flash.position.copy(player ? focus : source);
      flash.scale.setScalar((player ? 3.5 : 2.2) * (0.6 + burst));
      flash.material.opacity = charged ? 0.35 + burst * 0.6 : 0;
      ember.position.copy(disc.position);
      ember.scale.setScalar(0.9);
      ember.material.opacity = player ? 0 : 0.7 * (1 - smooth((t - 2.5) / 2));

      sparks.visible = t < 1.4;
      if (sparks.visible) {
        velocities.forEach((v, i) => {
          dummy.position.copy(target).addScaledVector(v, t);
          dummy.position.y -= 4.9 * t * t;
          dummy.lookAt(dummy.position.clone().add(v));
          dummy.scale.setScalar(Math.max(0, 1 - t / 1.4));
          dummy.updateMatrix();
          sparks.setMatrixAt(i, dummy.matrix);
        });
        sparks.instanceMatrix.needsUpdate = true;
      }
      const fade = 1 - smooth((t - (duration - 0.8)) / 0.8);
      smoke.forEach((s, i) => {
        const age = (t - 0.6 - i * 0.12);
        if (age < 0) { s.material.opacity = 0; return; }
        const life = (age % 2.2) / 2.2;
        s.position.copy(source).add(new THREE.Vector3(Math.sin(i * 2.4 + t) * 0.25 * life, life * 1.6, Math.cos(i * 1.7 + t) * 0.25 * life));
        s.scale.setScalar(0.25 + life * 0.9);
        s.material.opacity = 0.7 * Math.sin(life * Math.PI) * fade;
      });
      scorch.visible = !player && t > 2.9;

      const shown = Math.max(0, t - 0.6);
      const pop = Math.min(1, shown / 0.25);
      const wobble = calm ? 0 : Math.sin(t * 30) * Math.max(0, 1 - shown / 1.2);
      banner.style.transform = `translateX(-50%) scale(${0.6 + 0.4 * pop + Math.sin(pop * Math.PI) * 0.12}) rotate(${wobble * 3}deg)`;
      banner.style.opacity = String(shown > 0 ? fade : 0);

      const dist = (player ? 5 : 5.2) * (aspect < 1 ? 1.35 : 1);
      const orbit = view.clone().applyAxisAngle(up, Math.sin(t * 0.5) * 0.35);
      desired.copy(focus).addScaledVector(orbit, dist);
      const base = floor(desired);
      desired.y = Math.max(focus.y + (player ? 0.3 : 0.2), base + 1);
      if (hole.canopy) desired.y = Math.min(desired.y, Math.max(base + 1, floor(focus) + hole.canopy.height - 0.45));
      look.copy(focus);
      look.y += player ? 0.7 : 0.6;
      if (!calm && t < 0.6) desired.add(new THREE.Vector3(Math.sin(t * 60) * 0.08, Math.cos(t * 50) * 0.08, 0));
      return { x: focus.x, y: focus.y, z: -focus.z, bank: 0, nose: 0, heading: 0 };
    },
    dispose() {
      stop();
      scene.remove(root);
      overlay.remove();
      banner.remove();
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!(o instanceof THREE.Sprite)) m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      for (const m of [core, halo, arcs, sparks]) m.dispose();
      tex.dispose();
    },
  };
}
