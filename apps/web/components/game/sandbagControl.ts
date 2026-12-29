import * as THREE from "three";
import { FT, basketOf, distance, teeOf, type Hole } from "@/lib/game/holes";
import { CONDITIONS_LABEL, holeConditions } from "@/lib/game/sandbag";
import type { ThrowHandler } from "@/lib/game/shortGame";
import type { SandbagControl } from "@/components/avatar/sandbagAnimation";
import { drawSandbag } from "@/components/avatar/sandbagModel";
import type { SceneState } from "./gameScene";
import { throwUiFloor } from "./throwUiFloor";

const raycaster = new THREE.Raycaster();
const box = new THREE.Box3();
const corner = new THREE.Vector3();

/** True when the pointer is on the sand bag sitting on the disc bag. */
export function hitsSandbag(scene: THREE.Scene, camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement, e: PointerEvent) {
  if (e.target !== canvas) return false;
  const model = scene.getObjectByName("sandbag");
  if (!model?.visible) return false;
  camera.updateMatrixWorld();
  model.updateMatrixWorld(true);
  const rect = canvas.getBoundingClientRect();
  raycaster.setFromCamera(new THREE.Vector2(
    ((e.clientX - rect.left) / rect.width) * 2 - 1,
    -((e.clientY - rect.top) / rect.height) * 2 + 1,
  ), camera);
  if (raycaster.intersectObject(model, true).length) return true;
  box.setFromObject(model);
  if (box.isEmpty()) return false;
  const pad = e.pointerType === "touch" ? 14 : 8;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, visible = false;
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    corner.set(x, y, z).project(camera);
    if (corner.z < -1 || corner.z > 1) continue;
    visible = true;
    const sx = (corner.x + 1) / 2 * rect.width, sy = (1 - corner.y) / 2 * rect.height;
    minX = Math.min(minX, sx); maxX = Math.max(maxX, sx);
    minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
  }
  if (!visible) return false;
  const px = e.clientX - rect.left, py = e.clientY - rect.top;
  return px >= minX - pad && px <= maxX + pad && py >= minY - pad && py <= maxY + pad;
}

export function attachSandbag({ scene, hole, canvas, camera, getState, disabled }: {
  scene: THREE.Scene;
  hole: Hole;
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  getState: () => SceneState;
  disabled: () => boolean;
}) {
  const parent = canvas.parentElement ?? document.body;
  const bag = scene.getObjectByName("disc-bag");
  const control = () => bag?.userData.sandbag as SandbagControl | undefined;
  let conditions = holeConditions(hole);
  let hint = CONDITIONS_LABEL[conditions];
  let handler: ThrowHandler | null = null;
  let reopen = false;
  let wasActive = false;
  let sponsor: string | null = null;
  let shownKey = "";
  let pressed: { x: number; y: number } | null = null;
  let hovered = false;

  const icon = (size: string) => {
    const c = document.createElement("canvas");
    c.className = `${size} shrink-0 rounded-md`;
    c.setAttribute("aria-hidden", "true");
    return c;
  };

  const prompt = document.createElement("button");
  prompt.type = "button";
  prompt.setAttribute("data-sandbag", "");
  prompt.className = "flex w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#c9a66b] bg-desk/90 py-1 pl-1.5 pr-3 text-xs font-semibold text-[#e6c58c] shadow-lg hover:bg-[#c9a66b] hover:text-desk focus-visible:outline-2 focus-visible:outline-neon";
  const promptIcon = icon("h-4 w-6");
  const promptLabel = document.createElement("span");
  prompt.append(promptIcon, promptLabel);

  const dirt = document.createElement("button");
  dirt.type = "button";
  dirt.setAttribute("data-dirt", "");
  dirt.className = "flex w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#a0703f] bg-desk/90 py-1 pl-1.5 pr-3 text-xs font-semibold text-[#d9a874] shadow-lg hover:bg-[#a0703f] hover:text-desk focus-visible:outline-2 focus-visible:outline-neon";
  const dirtIcon = document.createElement("span");
  dirtIcon.className = "h-5 w-5 shrink-0 rounded-md bg-[#6b4426]";
  dirtIcon.setAttribute("aria-hidden", "true");
  const dirtLabel = document.createElement("span");
  dirt.append(dirtIcon, dirtLabel);

  const options = document.createElement("div");
  options.setAttribute("role", "group");
  options.setAttribute("aria-label", "Sand bag options");
  options.className = "absolute z-30 flex -translate-x-1/2 flex-col gap-1.5";
  options.hidden = true;
  options.append(prompt, dirt);
  parent.appendChild(options);

  const tag = document.createElement("div");
  tag.className = "pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full border border-[#c9a66b] bg-desk/90 px-2.5 py-1 text-xs font-semibold text-[#e6c58c]";
  tag.textContent = "Sand bag";
  tag.hidden = true;
  parent.appendChild(tag);

  const card = document.createElement("div");
  card.setAttribute("data-sandbag-card", "");
  card.setAttribute("role", "status");
  card.className = "pointer-events-none absolute z-20 flex max-w-[calc(100%-16px)] -translate-x-1/2 -translate-y-full items-center gap-3 rounded-xl border border-[#c9a66b] bg-desk/95 p-2 pr-4 text-ink shadow-lg";
  card.hidden = true;
  const cardIcon = icon("h-12 w-[75px]");
  const cardText = document.createElement("div");
  const cardTitle = document.createElement("p");
  cardTitle.className = "text-sm font-bold";
  const cardSponsor = document.createElement("p");
  cardSponsor.className = "text-sm font-semibold text-[#e6c58c]";
  const cardDetail = document.createElement("p");
  cardDetail.className = "text-xs text-muted";
  cardText.append(cardTitle, cardSponsor, cardDetail);
  card.append(cardIcon, cardText);
  parent.appendChild(card);

  function available() {
    const guide = handler?.guide;
    if (!guide || !control() || disabled()) return false;
    if (!bag?.visible || !scene.getObjectByName("sandbag")?.visible) return false;
    if (parent.hasAttribute("data-exploring") || parent.closest("[data-exploring]")) return false;
    const state = getState();
    if (state.camera === "overview" || distance(guide.lie, basketOf(hole)) < 0.05) return false;
    return distance(guide.lie, teeOf(hole)) < 0.1 || guide.remaining > 5 * FT + 0.0001;
  }

  const onTee = () => Boolean(handler?.guide && distance(handler.guide.lie, teeOf(hole)) < 0.1);
  const over = (e: PointerEvent) => available() && hitsSandbag(scene, camera, canvas, e);
  const menuOpen = () => {
    const menu = parent.querySelector<HTMLElement>("[data-disc-choices]");
    return Boolean(menu && !menu.hidden);
  };
  const setOpen = (open: boolean) => { options.hidden = !open; };

  function grab(useDirt = false) {
    const guide = handler?.guide;
    if (!guide || !available() || control()?.active() || (useDirt && !onTee())) return;
    setOpen(false);
    tag.hidden = true;
    reopen = menuOpen();
    parent.dispatchEvent(new CustomEvent("smdg:open-game-popup"));
    guide.change({ sandbag: true, dirt: useDirt });
    control()?.start(useDirt);
  }

  const fromPrompt = () => grab(false);
  const fromDirt = () => grab(true);
  const outside = (e: PointerEvent) => { if (!options.hidden && !options.contains(e.target as Node) && !over(e)) setOpen(false); };
  const down = (e: PointerEvent) => {
    pressed = null;
    if ((e.pointerType === "mouse" && e.button !== 0) || !over(e)) return;
    e.stopImmediatePropagation();
    pressed = { x: e.clientX, y: e.clientY };
  };
  const up = (e: PointerEvent) => {
    if (!pressed) return;
    const start = pressed;
    pressed = null;
    e.stopImmediatePropagation();
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) return;
    setOpen(options.hidden);
  };
  const cancel = () => { pressed = null; };
  const move = (e: PointerEvent) => {
    hovered = e.pointerType !== "touch" && over(e);
    if (hovered) canvas.style.cursor = "pointer";
  };
  const leave = () => { hovered = false; };

  dirt.addEventListener("click", fromDirt);
  prompt.addEventListener("click", fromPrompt);
  document.addEventListener("pointerdown", outside, true);
  window.addEventListener("pointerdown", down, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", cancel, true);
  window.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", leave);

  function place(node: HTMLElement, lift: number) {
    const model = scene.getObjectByName("sandbag");
    if (!model) return;
    const point = model.getWorldPosition(new THREE.Vector3()).project(camera);
    const x = (point.x + 1) / 2 * canvas.clientWidth;
    const y = (1 - point.y) / 2 * canvas.clientHeight;
    node.style.left = `${canvas.offsetLeft + Math.max(8, Math.min(canvas.clientWidth - 8, x))}px`;
    node.style.top = `${canvas.offsetTop + Math.max(8, y - lift)}px`;
  }

  return {
    active: () => Boolean(control()?.active()),
    over,
    onThrow(next: ThrowHandler | null) {
      handler = next;
    },
    render() {
      const state = getState();
      const next = state.avatar?.sandbagSponsor ?? "";
      if (next !== sponsor) {
        sponsor = next;
        for (const c of [promptIcon, cardIcon]) drawSandbag(c, next);
      }
      const used = Boolean(handler?.guide?.settings.sandbag);
      const usedDirt = used && Boolean(handler?.guide?.settings.dirt);
      const usedBag = used && !usedDirt;
      const dirtMode = Boolean(control()?.dirt());
      conditions = holeConditions(hole);
      hint = CONDITIONS_LABEL[conditions];
      const key = `${used}|${usedDirt}|${dirtMode}|${sponsor}|${conditions}`;
      if (key !== shownKey) {
        shownKey = key;
        promptLabel.textContent = usedBag ? "Sand bag used ✓" : "Use sand bag";
        prompt.title = sponsor ? `${sponsor} sand bag · ${hint}` : hint;
        prompt.setAttribute("aria-label", usedBag ? "Use sand bag again" : "Use sand bag");
        dirtLabel.textContent = usedDirt ? "Dirt used ✓" : "Rub hands in dirt";
        dirt.title = `Rub your hand in the mulch by the tee pad · ${hint}`;
        cardIcon.hidden = dirtMode;
        cardSponsor.textContent = sponsor ? `Sponsored by ${sponsor}` : "";
        cardSponsor.hidden = !sponsor || dirtMode;
        cardDetail.textContent = conditions === "mild" ? "Better grip for this throw" : `${hint}. Grip restored for this throw.`;
      }

      const active = Boolean(control()?.active());
      if (wasActive && !active && reopen) {
        reopen = false;
        window.setTimeout(() => parent.dispatchEvent(new CustomEvent(handler?.discSettings?.needsDisc && (handler.guide?.remaining ?? 0) > 10 ? "smdg:open-disc-bag" : "smdg:show-throw-menu")), 350);
      }
      wasActive = active;

      card.hidden = !active;
      if (active) {
        const t = control()!.elapsed();
        const title = dirtMode ? (t < 2.4 ? "Rubbing your hand in the dirt" : "Hands ready") : t < 1.2 ? "Grabbing your sand bag" : t < 2.1 ? "Your sand bag" : t < 4.35 ? "Tossing it for grip" : "Hands ready";
        if (cardTitle.textContent !== title) cardTitle.textContent = title;
        card.style.left = `${canvas.offsetLeft + canvas.clientWidth / 2}px`;
        const narrow = canvas.clientWidth < 900;
        card.style.width = narrow ? `${Math.min(320, canvas.clientWidth - 16)}px` : "";
        card.style.top = `${canvas.offsetTop + Math.min(throwUiFloor(canvas), canvas.clientHeight - (narrow ? 8 : 12))}px`;
      }

      dirt.hidden = !onTee();
      if (active || !available()) {
        setOpen(false);
        tag.hidden = true;
        return;
      }
      tag.hidden = !hovered || !options.hidden;
      if (!tag.hidden) place(tag, 10);
      if (!options.hidden) place(options, -8);
    },
    dispose() {
      dirt.removeEventListener("click", fromDirt);
      prompt.removeEventListener("click", fromPrompt);
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", cancel, true);
      window.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      options.remove();
      tag.remove();
      card.remove();
    },
  };
}
