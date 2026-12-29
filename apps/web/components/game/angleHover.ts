import * as THREE from "three";
import type { SceneState } from "./gameScene";
import { FT } from "@/lib/game/holes";
import { attachDiscHover } from "./discHover";
import { attachDiscBag } from "./discBag";
import { attachDiscAngleDrag } from "./discAngleDrag";
import { attachSignHover } from "./signHover";
import { createContextualView } from "./contextualView";
import { attachPickDisc } from "./pickDisc";
import { attachSandbag } from "./sandbagControl";
import { attachRetriever } from "./retriever";
import type { Hole } from "@/lib/game/holes";
import { throwUiFloor } from "./throwUiFloor";

type Options = {
  scene: THREE.Scene;
  hole: Hole;
  disc: THREE.Object3D;
  previewLine: THREE.Line;
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  getState: () => SceneState;
  disabled: () => boolean;
  dragging: () => boolean;
};

export function attachAngleHover({ canvas, camera, disc, previewLine, scene, hole, getState, disabled: blocked, dragging }: Options) {
  let sandbag: ReturnType<typeof attachSandbag> | null = null;
  const disabled = () => blocked() || Boolean(sandbag?.active());
  let discAngleDrag: ReturnType<typeof attachDiscAngleDrag> | null = null;
  const discHover = attachDiscHover({ canvas, camera, disc, disabled, dragging: () => dragging() || Boolean(discAngleDrag?.active()) });
  const discBag = attachDiscBag({ scene, hole, canvas, camera, disc, disabled, dragging });
  const pickDisc = attachPickDisc({ scene, hole, canvas, camera, getState, disabled });
  sandbag = attachSandbag({ scene, hole, canvas, camera, getState, disabled: blocked });
  const retriever = attachRetriever({ scene, canvas, getState });
  discAngleDrag = attachDiscAngleDrag({
    canvas, camera, disc, getState, disabled,
    overDisc: discHover.overDisc,
    menuActive: discHover.active,
  });
  const signRaycaster = new THREE.Raycaster();
  const overGear = (e: PointerEvent) => {
    if (discHover.overDisc(e) || pickDisc.over(e)) return true;
    const bag = scene.getObjectByName("disc-bag");
    if (!bag || !bag.visible) return false;
    const rect = canvas.getBoundingClientRect();
    signRaycaster.setFromCamera(new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    ), camera);
    return signRaycaster.intersectObject(bag, true).length > 0;
  };
  const signHover = attachSignHover({ scene, canvas, camera, dragging, blocked: overGear });
  const parent = canvas.parentElement ?? document.body;
  const overlay = document.createElement("div");
  overlay.className = "pointer-events-none absolute z-10";
  overlay.hidden = true;
  overlay.setAttribute("data-angle-controls", "");

  const left = document.createElement("button");
  const right = document.createElement("button");
  for (const button of [left, right]) {
    button.type = "button";
    button.className = "pointer-events-auto absolute top-0 w-[76px] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-neon/70 bg-desk/95 px-1 py-1.5 text-xs font-semibold text-ink shadow-lg hover:bg-neon hover:text-desk focus-visible:outline-2 focus-visible:outline-neon";
    overlay.appendChild(button);
  }
  parent.appendChild(overlay);

  let handler: ((delta: number) => void) | null = null;
  let anchor: { x: number; y: number } | null = null;
  let timer = 0;
  let touchStart: { x: number; y: number; id: number } | null = null;
  let pinned = false;
  const projected = new THREE.Vector3();

  function hide() {
    window.clearTimeout(timer);
    anchor = null;
    pinned = false;
    overlay.hidden = true;
  }

  function nearLine(clientX: number, clientY: number, tolerance = 18) {
    const rect = canvas.getBoundingClientRect();
    if (!previewLine.visible) return null;
    const positions = previewLine.geometry.getAttribute("position");
    if (!positions) return null;
    const count = Math.min(positions.count, previewLine.geometry.drawRange.count);
    camera.updateMatrixWorld();
    disc.updateMatrixWorld(true);
    const origin = disc.getWorldPosition(new THREE.Vector3());
    let best = Infinity;
    let result = { x: 0, y: 0 };
    let resultDistance = 0;
    const point = new THREE.Vector3();
    const project = (i: number) => {
      point.fromBufferAttribute(positions, i);
      previewLine.localToWorld(point);
      const distance = Math.hypot(point.x - origin.x, point.z - origin.z) / FT;
      projected.copy(point).project(camera);
      return {
        x: ((projected.x + 1) / 2) * rect.width,
        y: ((1 - projected.y) / 2) * rect.height,
        visible: projected.z >= -1 && projected.z <= 1,
        distance,
      };
    };
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let a = count ? project(0) : null;
    for (let i = 1; i < count; i++) {
      const b = project(i);
      if (a && a.visible && b.visible) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = dx * dx + dy * dy;
        const t = len ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len)) : 0;
        const x = a.x + dx * t;
        const y = a.y + dy * t;
        const d = Math.hypot(px - x, py - y);
        if (d < best) {
          best = d;
          result = { x, y };
          resultDistance = a.distance + (b.distance - a.distance) * t;
        }
      }
      a = b;
    }
    return best <= tolerance && resultDistance >= 10 ? result : null;
  }

  const contextualView = createContextualView({ scene, canvas, camera, disc, previewLine, hole, getState });
  function render() {
    discHover.render();
    pickDisc.render();
    sandbag?.render();
    retriever.render();
    contextualView.render();
    discAngleDrag?.render();
    discBag.render();
    signHover.render();
    if (discHover.active() || discBag.active() || signHover.active()) {
      hide();
      return;
    }
    if (!anchor) return;
    const state = getState();
    if (disabled() || !handler || dragging() || state.preview.length < 2) {
      hide();
      return;
    }
    const forehand = state.settings?.style === "forehand";
    const hyzer = state.settings?.hyzer ?? 0;
    const width = canvas.clientWidth;
    const x = Math.max(112, Math.min(width - 112, anchor.x));
    const y = Math.max(28, Math.min(throwUiFloor(canvas) - 28, anchor.y));
    overlay.hidden = false;
    overlay.style.left = `${canvas.offsetLeft + x}px`;
    overlay.style.top = `${canvas.offsetTop + y}px`;

    [left, right].forEach((button, index) => {
      const isHyzer = index === 0 ? !forehand : forehand;
      const name = isHyzer ? "Hyzer" : "Anhyzer";
      const active = isHyzer ? hyzer < 0 : hyzer > 0;
      const text = active ? `${Math.abs(hyzer)}°` : "+5°";
      const label = `${name}|${text}`;
      if (button.dataset.label !== label) {
        button.dataset.label = label;
        button.replaceChildren();
        const title = document.createElement("span");
        title.className = "block";
        title.textContent = name;
        const detail = document.createElement("span");
        detail.className = "block text-[11px] opacity-80";
        detail.textContent = text;
        button.append(title, detail);
      }
      button.dataset.delta = isHyzer ? "-5" : "5";
      button.style.left = `${index === 0 ? -70 : 70}px`;
      button.setAttribute("aria-label", `Increase ${name.toLowerCase()} by 5 degrees`);
      button.title = `Add 5° of ${name.toLowerCase()}`;
      button.disabled = isHyzer ? hyzer <= -45 : hyzer >= 45;
    });
  }

  function show(point: { x: number; y: number }) {
    window.clearTimeout(timer);
    if (!anchor) anchor = point;
    render();
  }

  function move(e: PointerEvent) {
    if (e.pointerType === "touch") return;
    if (discHover.active() || discBag.active() || signHover.active()) {
      hide();
      return;
    }
    if (disabled() || dragging()) {
      hide();
      return;
    }
    if (pinned) return;
    if (overlay.contains(e.target as Node)) {
      window.clearTimeout(timer);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (anchor) {
      const cx = Math.max(112, Math.min(rect.width - 112, anchor.x));
      const cy = Math.max(28, Math.min(throwUiFloor(canvas) - 28, anchor.y));
      if (Math.abs(x - cx) <= 112 && Math.abs(y - cy) <= 36) {
        window.clearTimeout(timer);
        return;
      }
    }
    const point = e.target === canvas ? nearLine(e.clientX, e.clientY) : null;
    if (point) {
      anchor = point;
      show(point);
    } else {
      hide();
    }
  }

  function down(e: PointerEvent) {
    if (e.target !== canvas) {
      if (pinned && !overlay.contains(e.target as Node)) hide();
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    touchStart = { x: e.clientX, y: e.clientY, id: e.pointerId };
    hide();
  }

  function up(e: PointerEvent) {
    if (!touchStart || e.pointerId !== touchStart.id) return;
    const moved = Math.hypot(e.clientX - touchStart.x, e.clientY - touchStart.y);
    touchStart = null;
    const tolerance = e.pointerType === "touch" ? 12 : 8;
    if (e.target === canvas && moved < tolerance && !disabled() && !discHover.overDisc(e) && !discAngleDrag?.overArrow(e) && !signHover.active()) {
      const point = nearLine(e.clientX, e.clientY, e.pointerType === "touch" ? 26 : 18);
      if (point) {
        // Wait until the drag handler has released the pointer.
        timer = window.setTimeout(() => {
          pinned = true;
          show(point);
        }, 0);
      }
    }
  }

  function cancel() {
    touchStart = null;
  }

  function leave(e: PointerEvent) {
    if (e.pointerType === "touch" || pinned) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, 200);
  }

  function enter() {
    window.clearTimeout(timer);
  }

  function click(e: MouseEvent) {
    const button = e.currentTarget as HTMLButtonElement;
    if (!disabled()) handler?.(Number(button.dataset.delta));
  }

  left.addEventListener("click", click);
  right.addEventListener("click", click);
  parent.addEventListener("pointermove", move);
  parent.addEventListener("pointerdown", down, true);
  parent.addEventListener("pointerup", up);
  parent.addEventListener("pointercancel", cancel);
  parent.addEventListener("pointerleave", leave);
  parent.addEventListener("pointerenter", enter);

  return {
    onChange(next: (delta: number) => void) {
      handler = next;
    },
    onThrow(next: Parameters<typeof discHover.onThrow>[0]) {
      discHover.onThrow(next);
      discBag.onThrow(next);
      pickDisc.onThrow(next);
      sandbag?.onThrow(next);
      discAngleDrag?.onThrow(next);
    },
    render,
    /** True when a press belongs to the disc, bag, a sign, or the trajectory line. */
    claims: (e: PointerEvent) => overGear(e) || Boolean(sandbag?.over(e)) || Boolean(discAngleDrag?.overArrow(e)) || signHover.over(e) || nearLine(e.clientX, e.clientY, e.pointerType === "touch" ? 26 : 24) !== null,
    dispose() {
      hide();
      contextualView.dispose();
      discAngleDrag?.dispose();
      discHover.dispose();
      discBag.dispose();
      pickDisc.dispose();
      sandbag?.dispose();
      retriever.dispose();
      signHover.dispose();
      parent.removeEventListener("pointermove", move);
      parent.removeEventListener("pointerdown", down, true);
      parent.removeEventListener("pointerup", up);
      parent.removeEventListener("pointercancel", cancel);
      parent.removeEventListener("pointerleave", leave);
      parent.removeEventListener("pointerenter", enter);
      overlay.remove();
    },
  };
}
