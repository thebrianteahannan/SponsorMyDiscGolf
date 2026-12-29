import * as THREE from "three";
import { createAvatarModel } from "@/components/avatar/avatarModel";
import { DEFAULT_AVATAR } from "@/lib/game/avatar";
import { COMPANION_EVENT, readCompanions } from "@/lib/game/companions";
import { DOG_BREEDS, dogBreed, type DogBreed } from "@/lib/game/dogGuide";
import type { Hole } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";
import { soundOn } from "./gameAudio";
import { createDogModel, type DogModel } from "./dogModel";

const CADDIE = { ...DEFAULT_AVATAR, shirt: "#1f3d32", shirtStyle: "polo" as const, pants: "#c4b48a", lower: "pants" as const, hat: "cap" as const, hatColor: "#1f3d32", shirtName: "Caddie", facialHair: "none" as const, glasses: false };

/** A caddie and a dog that walk with the player, plus the breed card. */
export function createCompanions(scene: THREE.Scene, hole: Hole, canvas: HTMLCanvasElement, camera: THREE.PerspectiveCamera, shadows: boolean, player: () => THREE.Vector3 | null, busy: () => boolean) {
  const parent = canvas.parentElement ?? document.body;
  const raycaster = new THREE.Raycaster();
  let choice = readCompanions();
  let caddie: ReturnType<typeof createAvatarModel> | null = null;
  let dog: DogModel | null = null;
  let breed: DogBreed | null = null;
  let shown = false;
  let turn = 0, pitch = 0;
  let pressed: { x: number; y: number; id: number } | null = null;
  const target = new THREE.Vector3(), offset = new THREE.Vector3();

  const card = document.createElement("section");
  card.hidden = true;
  card.tabIndex = -1;
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "Dog guide");
  card.setAttribute("data-dog-card", "");
  card.className = "absolute z-[34] flex flex-col gap-2 overflow-y-auto rounded-xl border border-line bg-desk/95 p-3 text-sm text-ink shadow-2xl outline-none";
  card.style.cssText = "right:12px;top:60px;width:330px;max-height:calc(100% - 124px);";
  const title = document.createElement("h2");
  title.className = "m-0 font-display text-2xl leading-tight";
  const group = document.createElement("p");
  group.className = "m-0 text-xs italic text-muted";
  const body = document.createElement("div");
  body.className = "flex flex-col gap-2";
  const nav = document.createElement("div");
  nav.className = "flex items-center justify-between gap-2";
  const button = (text: string, label: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.setAttribute("aria-label", label);
    b.className = "cursor-pointer rounded-lg border border-line px-3 py-1.5 text-sm font-semibold text-ink hover:border-neon";
    return b;
  };
  const prev = button("← Previous", "Previous breed");
  const next = button("Next →", "Next breed");
  const count = document.createElement("span");
  count.className = "text-xs text-muted";
  const closeBtn = button("✕", "Close dog guide");
  closeBtn.className += " self-end";
  nav.append(prev, count, next);
  const hint = document.createElement("p");
  hint.className = "m-0 text-xs text-muted";
  hint.textContent = "Tap your dog on the course to look closer. Drag to look around it.";
  card.append(closeBtn, title, group, body, nav, hint);
  parent.append(card);
  const style = document.createElement("style");
  style.textContent = `[data-dog] > :not(canvas, style, [data-dog-card], [data-game="menu-links"]) { visibility: hidden !important; }`;
  parent.append(style);

  const tag = document.createElement("div");
  tag.className = "pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full bg-desk/90 px-2.5 py-1 text-xs font-semibold text-neon";
  tag.hidden = true;
  parent.append(tag);

  function row(label: string, text: string) {
    const p = document.createElement("p");
    p.className = "m-0 leading-snug";
    const b = document.createElement("b");
    b.className = "text-neon";
    b.textContent = `${label} `;
    p.append(b, text);
    return p;
  }

  function bark() {
    if (!soundOn()) return;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const small = (breed?.shape.size ?? 1) < 0.7;
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(small ? 520 : 280, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(small ? 240 : 140, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.05, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.22);
    osc.onended = () => void ctx.close();
  }

  function paint(entry: DogBreed) {
    title.textContent = entry.name;
    group.textContent = entry.group;
    body.replaceChildren(row("How to spot it:", entry.look), row("Sound:", entry.sound), row("Did you know?", entry.fact));
    const index = DOG_BREEDS.findIndex((dogBreedEntry) => dogBreedEntry.id === entry.id);
    count.textContent = `${index + 1} of ${DOG_BREEDS.length}`;
  }

  function showBreed(entry: DogBreed) {
    if (dog && dog.group.userData.breed !== entry.id) {
      scene.remove(dog.group);
      dog.dispose();
      dog = createDogModel(entry, shadows);
      dog.group.name = "player-dog";
      dog.group.userData.breed = entry.id;
      scene.add(dog.group);
    }
    breed = entry;
  }

  function open(entry: DogBreed) {
    showBreed(entry);
    turn = 0;
    pitch = 0;
    paint(entry);
    card.hidden = false;
    shown = true;
    parent.setAttribute("data-dog", "");
    card.focus({ preventScroll: true });
    bark();
  }

  function close() {
    if (!shown) return;
    shown = false;
    card.hidden = true;
    parent.removeAttribute("data-dog");
    tag.hidden = true;
    const picked = dogBreed(choice.dog);
    if (picked) showBreed(picked);
  }

  function clearModels() {
    if (caddie) {
      const bag = caddie.group.getObjectByName("caddie-bag") as THREE.Mesh | undefined;
      if (bag) { bag.geometry.dispose(); (bag.material as THREE.Material).dispose(); }
      scene.remove(caddie.group);
      caddie.dispose();
      caddie = null;
    }
    if (dog) { scene.remove(dog.group); dog.dispose(); dog = null; }
  }

  function sync() {
    choice = readCompanions();
    clearModels();
    close();
    if (choice.caddie) {
      caddie = createAvatarModel(CADDIE, shadows);
      caddie.group.name = "caddie";
      caddie.heldDisc.visible = false;
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.16), new THREE.MeshStandardMaterial({ color: "#3a2a22", roughness: 0.8 }));
      bag.position.set(0, 1.05, 0.2);
      bag.castShadow = shadows;
      bag.name = "caddie-bag";
      caddie.group.add(bag);
      scene.add(caddie.group);
    }
    const picked = dogBreed(choice.dog);
    if (picked) {
      dog = createDogModel(picked, shadows);
      dog.group.name = "player-dog";
      dog.group.userData.breed = picked.id;
      scene.add(dog.group);
      breed = picked;
    }
  }

  function place(group: THREE.Object3D, x: number, z: number, yaw: number, time: number, gait: number) {
    const ground = terrainHeight(hole, { x, z });
    group.position.set(x, ground, -z);
    group.rotation.y = yaw;
    group.position.y = ground + Math.abs(Math.sin(time * gait)) * 0.02;
  }

  function dogAt(x: number, y: number) {
    if (!dog || !dog.group.visible) return false;
    const rect = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    dog.group.updateMatrixWorld(true);
    raycaster.setFromCamera(new THREE.Vector2((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2), camera);
    return raycaster.intersectObject(dog.group, true).length > 0;
  }

  function down(e: PointerEvent) {
    pressed = null;
    if (e.target !== canvas || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0) || busy()) return;
    pressed = { x: e.clientX, y: e.clientY, id: e.pointerId };
  }
  function up(e: PointerEvent) {
    const start = pressed;
    pressed = null;
    if (!start || e.pointerId !== start.id || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return;
    if (!dogAt(e.clientX, e.clientY)) return;
    const picked = dogBreed(choice.dog);
    if (!picked) return;
    canvas.setAttribute("data-dog-hit", "");
    window.setTimeout(() => { canvas.removeAttribute("data-dog-hit"); open(picked); }, 0);
  }

  function hover(x: number, y: number) {
    if (shown || !dogAt(x, y) || !breed) { tag.hidden = true; return; }
    const rect = canvas.getBoundingClientRect();
    const p = dog!.group.position.clone();
    p.y += 0.55;
    p.project(camera);
    tag.hidden = false;
    tag.textContent = breed.name;
    tag.style.left = `${canvas.offsetLeft + (p.x + 1) / 2 * rect.width}px`;
    tag.style.top = `${canvas.offsetTop + (1 - p.y) / 2 * rect.height - 8}px`;
  }
  function key(e: KeyboardEvent) {
    if (!shown || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape") close();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  const step = (by: number) => {
    if (!breed) return;
    const index = DOG_BREEDS.findIndex((entry) => entry.id === breed!.id);
    open(DOG_BREEDS[(index + by + DOG_BREEDS.length) % DOG_BREEDS.length]);
  };
  prev.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  closeBtn.addEventListener("click", close);
  const refresh = () => sync();
  const hide = () => close();
  window.addEventListener(COMPANION_EVENT, refresh);
  parent.addEventListener("smdg:open-game-popup", hide);
  const move = (e: PointerEvent) => { if (e.target === canvas && !e.buttons) hover(e.clientX, e.clientY); };
  window.addEventListener("pointerdown", down, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("keydown", key, true);
  canvas.addEventListener("pointermove", move);
  const leave = () => { tag.hidden = true; };
  canvas.addEventListener("pointerleave", leave);
  sync();

  return {
    focused: () => shown,
    close,
    clear: () => shown && dog ? { x: dog.group.position.x, y: dog.group.position.y + 0.4, z: -dog.group.position.z } : null,
    drag(dx: number, dy: number) {
      if (!shown) return false;
      turn -= dx * 0.008;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.006, -0.5, 0.9);
      return true;
    },
    frame(desired: THREE.Vector3, look: THREE.Vector3) {
      if (!shown || !dog) return;
      const at = dog.group.position;
      target.set(at.x, at.y + 0.35 * (breed?.shape.size ?? 1), at.z);
      const far = 1.6 + (breed?.shape.size ?? 1) * 0.8;
      const yaw = dog.group.rotation.y + Math.PI * 0.75 + turn;
      const tilt = THREE.MathUtils.clamp(0.25 + pitch, -0.4, 1);
      offset.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt)).multiplyScalar(far);
      desired.copy(target).add(offset);
      desired.y = Math.max(desired.y, terrainHeight(hole, { x: desired.x, z: -desired.z }) + 0.35);
      look.copy(target);
    },
    update(delta: number, time: number) {
      const at = player();
      const hideNow = busy() || !at;
      if (caddie) caddie.group.visible = !hideNow;
      if (dog) dog.group.visible = !hideNow;
      if (hideNow || !at) { if (shown) close(); tag.hidden = true; return; }
      const yaw = scene.getObjectByName("game-avatar")?.rotation.y ?? 0;
      const fx = Math.sin(-yaw), fz = Math.cos(-yaw);
      const px = at.x, pz = -at.z;
      if (caddie) {
        const x = px - fx * 1.7 - fz * 1.15;
        const z = pz - fz * 1.7 + fx * 1.15;
        place(caddie.group, x, z, yaw, time, 3);
        caddie.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(time * 6 + i * Math.PI) * 0.25; });
        caddie.heldDisc.visible = false;
      }
      if (dog) {
        const x = px - fx * 1.15 + fz * 1.05;
        const z = pz - fz * 1.15 - fx * 1.05;
        place(dog.group, x, z, yaw, time, 8);
        dog.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(time * 9 + (i % 2) * Math.PI) * 0.45; });
        dog.tail.rotation.y = Math.sin(time * 8) * 0.45;
        dog.body.position.y = Math.sin(time * 9) * 0.01;
      }
      void delta;
    },
    dispose() {
      close();
      clearModels();
      card.remove();
      tag.remove();
      style.remove();
      window.removeEventListener(COMPANION_EVENT, refresh);
      parent.removeEventListener("smdg:open-game-popup", hide);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("keydown", key, true);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
    },
  };
}
