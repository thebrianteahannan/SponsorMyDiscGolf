import * as THREE from "three";
import { PULL_TIME, type BagPick } from "@/components/avatar/pickDiscStance";
import type { Hole } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";
import { BAG_DISC_RADIUS } from "./bagDiscs";
import type { BagDisc } from "./discBagModel";

const smooth = (x: number) => { const t = THREE.MathUtils.clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const back = (x: number) => { const t = THREE.MathUtils.clamp(x, 0, 1) - 1; return 1 + 2.2 * t * t * t + 1.2 * t * t; };

/** Fans the bag's discs out in front of the camera and animates pulling one out. */
export function createBagPicker({ scene, bag, discs, camera, hole, held }: {
  scene: THREE.Object3D; bag: THREE.Group; discs: BagDisc[]; camera: THREE.PerspectiveCamera; hole: Hole; held: THREE.Object3D;
}) {
  const pick: BagPick = { browsing: false, pull: null, hand: new THREE.Vector3(), side: 1 };
  bag.userData.pick = pick;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const ringGeo = new THREE.TorusGeometry(BAG_DISC_RADIUS * 1.1, 0.006, 8, 48);
  const focusRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, toneMapped: false, fog: false }));
  const pickRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x7dff5a, transparent: true, opacity: 0.95, toneMapped: false, fog: false }));
  const lamp = new THREE.PointLight(0xfff4e0, 0, 5, 1.2);
  for (const o of [focusRing, pickRing]) { o.visible = false; o.raycast = () => {}; }
  bag.add(focusRing, pickRing, lamp);

  const lift = discs.map(() => 0);
  const hover = discs.map(() => 0);
  const slots = discs.map(() => new THREE.Vector3());
  const faceQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  const spinQ = new THREE.Quaternion(), tiltQ = new THREE.Quaternion(), q = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), from = new THREE.Vector3(), fromLook = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let opened = 0, last = performance.now(), focus = -1, recommended = -1, drag = 0, dragIndex = -1;
  let layout = { width: 2, height: 1, center: 1.2 };
  let area = { x: 0, y: 0, w: 1, h: 1 };
  let done: (() => void) | null = null;
  let heldShown: boolean | null = null;
  let pullFrom = new THREE.Vector3();
  let glow = 1.2;

  pick.hold = () => {
    const pull = pick.pull;
    if (!pull || pull.t < 0.4) return;
    const chosen = pull.disc as BagDisc;
    const home = chosen.userData.home as THREE.Vector3;
    const hand = bag.worldToLocal(pick.hand.clone());
    const rise = smooth((pull.t - 0.6) / 0.55);
    // Grip the top rim while lifting, then the side rim once it is held up.
    const grip = new THREE.Vector3(pick.side * (0.05 + rise * BAG_DISC_RADIUS * 0.7), -BAG_DISC_RADIUS * (1 - rise * 0.8) - 0.01, 0.01);
    chosen.position.copy(home).lerp(hand.add(grip), smooth((pull.t - 0.4) / 0.08));
    chosen.scale.setScalar(1 + rise * 0.2);
    spinQ.setFromAxisAngle(Y, rise * Math.PI * 2);
    q.copy(faceQ).multiply(spinQ);
    chosen.quaternion.slerpQuaternions(chosen.userData.homeQ, q, smooth((pull.t - 0.4) / 0.2));
  };

  function arrange(cols: number) {
    const gap = BAG_DISC_RADIUS * 2.45, rowGap = BAG_DISC_RADIUS * 2.75;
    const rows = Math.ceil(discs.length / cols);
    const bottom = 0.78;
    discs.forEach((_, i) => {
      const r = Math.floor(i / cols), c = i % cols;
      const inRow = Math.min(cols, discs.length - r * cols);
      const u = inRow > 1 ? (c - (inRow - 1) / 2) / ((cols - 1) / 2) : 0;
      slots[i].set((c - (inRow - 1) / 2) * gap, bottom + (rows - 1 - r) * rowGap + (1 - u * u) * 0.08, 0.3 - u * u * 0.15);
    });
    const height = bottom + (rows - 1) * rowGap + 0.08 + BAG_DISC_RADIUS * 1.4;
    layout = { width: cols * gap + 0.14, height, center: height / 2 };
  }

  function frame(aspect: number) {
    // Fit the fanned discs and bag inside the part of the view left free by the controls.
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const tanV = Math.tan(fov / 2), tanH = tanV * aspect;
    const dist = Math.max(layout.height / (2 * tanV * area.h), layout.width / (2 * tanH * area.w)) * 1.08;
    const cx = area.x + area.w / 2 - 0.5, cy = area.y + area.h / 2 - 0.5;
    const shiftX = -cx * 2 * tanH * dist, shiftY = cy * 2 * tanV * dist;
    const target = new THREE.Vector3(shiftX, layout.center + shiftY, 0.2);
    look.copy(bag.localToWorld(target.clone()));
    eye.copy(bag.localToWorld(target.clone().add(new THREE.Vector3(0, dist * 0.12, dist))));
    const floor = terrainHeight(hole, { x: eye.x, z: -eye.z });
    eye.y = Math.max(eye.y, floor + 0.4);
  }

  function hideHeld(on: boolean) {
    const spinner = held.children[0];
    if (!spinner) return;
    if (on) { if (heldShown === null || spinner.visible) heldShown = spinner.visible; spinner.visible = false; }
    else if (heldShown !== null) { spinner.visible = heldShown; heldShown = null; }
  }

  function reset() {
    pick.browsing = false;
    pick.pull = null;
    scene.userData.bagPicking = false;
    done = null;
    focusRing.visible = pickRing.visible = false;
    lamp.intensity = 0;
    lift.fill(0); hover.fill(0);
    for (const d of discs) { d.position.copy(d.userData.home); d.quaternion.copy(d.userData.homeQ); d.scale.setScalar(1); d.visible = true; }
    hideHeld(false);
    const avatar = scene.getObjectByName("game-avatar");
    if (avatar) avatar.visible = true;
  }

  return {
    pick,
    open(index: number) {
      if (pick.browsing) return;
      reset();
      pick.browsing = true;
      glow = document.querySelector("canvas[data-night]") ? 3 : 1.2;
      scene.userData.bagPicking = true;
      focus = index;
      opened = 0;
      from.copy(camera.position);
      fromLook.copy(camera.position).addScaledVector(camera.getWorldDirection(tmp), 6);
      hideHeld(true);
    },
    close() { if (pick.browsing || pick.pull) reset(); },
    active: () => pick.browsing || Boolean(pick.pull),
    pulling: () => Boolean(pick.pull),
    setFocus(i: number) { focus = i; },
    setRecommended(i: number) { recommended = i; },
    setDrag(i: number, amount: number) { dragIndex = i; drag = amount; },
    setArea(next: typeof area, cols: number) { area = next; arrange(cols); },
    pull(i: number, finish: () => void) {
      if (!pick.browsing) return;
      pick.browsing = false;
      pick.pull = { disc: discs[i], t: 0 };
      pullFrom = discs[i].position.clone();
      done = finish;
      focusRing.visible = pickRing.visible = false;
      from.copy(camera.position);
      fromLook.copy(look);
      if (calm) { const f = done; reset(); f(); }
    },
    /** Screen position and radius of a fanned disc. */
    screen(i: number, w: number, h: number) {
      const d = discs[i];
      const c = d.getWorldPosition(new THREE.Vector3());
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const e = c.clone().addScaledVector(right, BAG_DISC_RADIUS * d.scale.x).project(camera);
      c.project(camera);
      return { x: (c.x + 1) / 2 * w, y: (1 - c.y) / 2 * h, r: Math.abs(e.x - c.x) / 2 * w };
    },
    update() {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!pick.browsing && !pick.pull) return;
      const time = now / 1000;
      bag.updateMatrixWorld(true);
      if (pick.browsing) {
        opened += dt;
        hideHeld(true);
        frame(camera.aspect);
        const k = calm ? 1 : smooth(opened / 0.55);
        camera.position.lerpVectors(from, eye, k);
        camera.lookAt(tmp.lerpVectors(fromLook, look, k));
        camera.updateMatrixWorld();
        lamp.position.set(0, layout.center + 0.6, 1.8);
        lamp.intensity = glow * k;
        discs.forEach((d, i) => {
          const target = calm || opened > 0.15 + i * 0.035 ? 1 : 0;
          lift[i] = Math.min(1, lift[i] + dt * 2.6 * target);
          hover[i] += ((i === focus ? 1 : 0) - hover[i]) * (1 - Math.exp(-dt * 12));
          const home = d.userData.home as THREE.Vector3;
          const t = lift[i];
          // Rise out of the bag, then spread into the fan.
          const out = smooth(t / 0.35), up = back((t - 0.25) / 0.75);
          d.position.set(home.x, home.y + out * 0.36, home.z);
          d.position.lerp(slots[i], up);
          d.position.y += Math.sin(time * 1.8 + i) * 0.012 * t + hover[i] * 0.03;
          d.position.z += hover[i] * 0.12;
          if (i === dragIndex) { d.position.y += drag * 0.5; d.position.z += drag * 0.2; }
          d.scale.setScalar(1 + hover[i] * 0.15);
          spinQ.setFromAxisAngle(Y, Math.sin(time * 1.2 + i * 0.7) * 0.08 * t + (1 - smooth(t)) * Math.PI * 2);
          tiltQ.setFromAxisAngle(Z, (d.position.x - 0) * -0.12 * t + Math.sin(time + i) * 0.04 * t);
          q.copy(faceQ).multiply(tiltQ).multiply(spinQ);
          d.quaternion.slerpQuaternions(d.userData.homeQ, q, smooth(t * 1.5));
        });
        const place = (ring: THREE.Mesh, i: number, pulse: number) => {
          ring.visible = i >= 0 && lift[i] > 0.8;
          if (!ring.visible) return;
          const d = discs[i];
          ring.position.copy(d.position);
          ring.scale.setScalar(d.scale.x * pulse);
        };
        place(pickRing, recommended, 1 + Math.sin(time * 4) * 0.04);
        place(focusRing, focus !== recommended ? focus : -1, 1);
        return;
      }
      const pull = pick.pull!;
      pull.t += dt;
      const chosen = pull.disc as BagDisc;
      discs.forEach((d, i) => {
        if (d === chosen) return;
        const k2 = smooth(pull.t / 0.3);
        d.position.lerp(d.userData.home, k2);
        d.quaternion.slerp(d.userData.homeQ, k2);
        d.scale.setScalar(THREE.MathUtils.lerp(d.scale.x, 1, k2));
        lift[i] = 0;
      });
      const home = chosen.userData.home as THREE.Vector3;
      if (pull.t < 0.4) {
        const k3 = smooth(pull.t / 0.35);
        chosen.position.lerpVectors(pullFrom, home, k3);
        chosen.scale.setScalar(THREE.MathUtils.lerp(chosen.scale.x, 1, 0.3));
        chosen.quaternion.slerpQuaternions(faceQ, chosen.userData.homeQ, k3);
      } else pick.hold?.();
      // Pull back to show the player lifting the disc out.
      const wide = smooth(pull.t / 0.5);
      const center = bag.localToWorld(new THREE.Vector3(-pick.side * 0.38, 0.9, 0.1));
      const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      const far = Math.max(1.6 / tanV, 1.1 / (tanV * camera.aspect));
      const view = bag.localToWorld(new THREE.Vector3(-pick.side * 0.1, 1.3, far));
      view.y = Math.max(view.y, terrainHeight(hole, { x: view.x, z: -view.z }) + 0.5);
      camera.position.lerpVectors(from, view, wide);
      camera.lookAt(tmp.lerpVectors(fromLook, center, wide));
      camera.updateMatrixWorld();
      lamp.intensity = glow * (1 - wide * 0.6);
      if (pull.t >= PULL_TIME) {
        const f = done;
        reset();
        f?.();
      }
    },
    dispose() {
      reset();
      bag.remove(focusRing, pickRing, lamp);
      ringGeo.dispose();
      focusRing.material.dispose();
      pickRing.material.dispose();
      lamp.dispose();
      delete bag.userData.pick;
    },
  };
}
