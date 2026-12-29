import * as THREE from "three";
import { basketOf, distance, type Hole } from "@/lib/game/holes";
import type { SceneState } from "./gameScene";
import type { SignInfo } from "./signHover";
import { throwUiFloor } from "./throwUiFloor";

export function createContextualView({ scene, canvas, camera, disc, previewLine, hole, getState }: {
  scene: THREE.Scene;
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  disc: THREE.Object3D;
  previewLine: THREE.Line;
  hole: Hole;
  getState: () => SceneState;
}) {
  const parent = canvas.parentElement ?? document.body;
  let showSigns = true;
  parent.setAttribute("data-show-signs", "");
  let hintUntil = 0;
  let hintHover = false;

  const style = document.createElement("style");
  style.textContent = `
    [data-context-hide-controls] [aria-label="Launch angle and power"],
    [data-context-hide-controls] [data-throw-panel-toggle],
    [data-game="scene"]:has([data-disc-choices]:not([hidden])) [data-throw-panel-toggle],
    [data-context-hide-circles] [data-putting-circles],
    [data-context-hide-hint] [data-game="hint"],
    [data-game="scene"]:has(> [data-disc-bag]:not([hidden])) > [data-game="camera"] > :not([data-shot-timer]),
    [data-game="scene"]:has(> [data-disc-bag]:not([hidden])) > :not(canvas, [data-disc-bag], style, [data-game="camera"], [data-shot-clock]),
    [data-game="scene"]:has([data-marshal]) [data-camera-tilt],
    :has(> [data-lightning]:not([hidden])) [data-camera-tilt] { display: none !important; }
    [data-game="scene"]:has(> [data-disc-bag]:not([hidden])) > [data-game="camera"] { right: 64px; z-index: 31; }
    @media (max-width: 639px) {
      [data-game="camera"]:has([aria-label="Full screen"]) [data-shot-timer] { position: absolute; right: 0; top: 48px; }
      [data-game="scene"]:has([data-game="camera"] [aria-label="Full screen"]):has([data-shot-timer]) [data-putting-circles] { top: 100px; }
    }
  `;
  parent.appendChild(style);

  const toggle = (name: string, value: boolean) => {
    if (parent.hasAttribute(name) !== value) parent.toggleAttribute(name, value);
  };

  function lineDistance(clientX: number, clientY: number) {
    if (!previewLine.visible) return Infinity;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left, y = clientY - rect.top;
    const positions = previewLine.geometry.getAttribute("position");
    if (!positions) return Infinity;
    const count = Math.min(positions.count, previewLine.geometry.drawRange.count);
    let best = Infinity;
    let previous: { x: number; y: number } | null = null;
    const p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      p.fromBufferAttribute(positions, i);
      previewLine.localToWorld(p).project(camera);
      const current = { x: (p.x + 1) / 2 * rect.width, y: (1 - p.y) / 2 * rect.height };
      if (previous) {
        const dx = current.x - previous.x, dy = current.y - previous.y;
        const t = Math.max(0, Math.min(1, ((x - previous.x) * dx + (y - previous.y) * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(x - previous.x - t * dx, y - previous.y - t * dy));
      }
      previous = current;
    }
    return best;
  }

  function move(e: PointerEvent) {
    hintHover = e.pointerType !== "touch" && e.target === canvas && lineDistance(e.clientX, e.clientY) < 24;
    if (e.type === "pointerdown" && e.pointerType === "touch" && e.target === canvas && lineDistance(e.clientX, e.clientY) < 30) {
      hintUntil = Date.now() + 3000;
    }
  }
  function leave() {
    hintHover = false;
  }
  parent.addEventListener("pointermove", move);
  parent.addEventListener("pointerdown", move);
  parent.addEventListener("pointerleave", leave);

  function signs(e: Event) {
    showSigns = (e as CustomEvent<boolean>).detail;
  }
  parent.addEventListener("smdg:toggle-signs", signs);
  parent.addEventListener("smdg:position-throw-menu", positionMenu);

  function positionMenu() {
    const menu = parent.querySelector<HTMLElement>("[data-disc-choices]");
    if (!menu || menu.hidden) return;
    const width = canvas.clientWidth;
    const floor = throwUiFloor(canvas);
    const score = document.querySelector<HTMLElement>("[data-game=\"score\"]");
    const topMin = score ? Math.max(8, score.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top + 6) : 8;
    menu.style.maxHeight = `${Math.max(96, floor - topMin)}px`;
    menu.style.overflowY = "auto";
    const w = menu.offsetWidth, h = menu.offsetHeight;
    const p = disc.getWorldPosition(new THREE.Vector3()).project(camera);
    const dx = (p.x + 1) / 2 * width;
    const dy = (1 - p.y) / 2 * canvas.clientHeight;
    let x: number, bottom: number;
    if (width >= 700) {
      // Place the guided menu beside the player to keep the player and hole visible.
      const right = dx + 150;
      const left = dx - 65 - w;
      if (right + w <= width - 12) x = right;
      else if (left >= 12) x = left;
      else x = Math.max(12, width - w - 12);
      bottom = Math.min(floor, Math.max(h + topMin, dy + 100));
    } else {
      x = Math.max(4, (width - w) / 2);
      const top = Math.min(130, Math.max(topMin, floor - h));
      bottom = Math.min(floor, top + h);
    }
    menu.style.left = `${canvas.offsetLeft + x + w / 2}px`;
    menu.style.top = `${canvas.offsetTop + bottom}px`;
  }

  return {
    render() {
      const state = getState();
      const settings = state.settings;
      const linedUp = Boolean(settings && !settings.needsDisc && settings.linedUp);
      const exploring = parent.hasAttribute("data-exploring");
      const signs = scene.getObjectByName("tee-signs");
      const bag = scene.getObjectByName("disc-bag");
      const bagMenu = parent.querySelector<HTMLElement>("[data-disc-bag]");
      const scenic = showSigns || exploring || state.camera === "overview";
      if (signs) {
        signs.visible = true;
        for (const sign of signs.children) {
          sign.visible = scenic || Boolean((sign.userData.sign as SignInfo | undefined)?.sponsor);
        }
      }
      if (bag) bag.visible = scenic || Boolean(settings?.needsDisc) || Boolean(bagMenu && !bagMenu.hidden) || Boolean(bag.userData.sandbag?.active());

      toggle("data-context-hide-controls", Boolean(settings?.needsDisc || bag?.userData.sandbag?.active() || scene.getObjectByName("marshal")?.visible));
      toggle("data-context-hide-circles", distance(state.lie, basketOf(hole)) > 30);
      toggle("data-context-hide-hint", !linedUp || !(hintHover || Date.now() < hintUntil));

      positionMenu();
    },
    dispose() {
      parent.removeEventListener("pointermove", move);
      parent.removeEventListener("pointerdown", move);
      parent.removeEventListener("pointerleave", leave);
      parent.removeEventListener("smdg:toggle-signs", signs);
      parent.removeEventListener("smdg:position-throw-menu", positionMenu);
      for (const name of ["data-context-hide-controls", "data-context-hide-circles", "data-context-hide-hint"]) parent.removeAttribute(name);
      style.remove();
    },
  };
}
