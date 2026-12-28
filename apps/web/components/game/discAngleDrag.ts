import * as THREE from "three";
import type { ThrowHandler } from "@/lib/game/shortGame";
import type { SceneState } from "./gameScene";

export const discAngleEvents = new WeakSet<Event>();

type Options = {
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  disc: THREE.Object3D;
  getState: () => SceneState;
  disabled: () => boolean;
  overDisc: (e: PointerEvent) => boolean;
  menuActive: () => boolean;
};

export function attachDiscAngleDrag({ canvas, camera, disc, getState, disabled, overDisc, menuActive }: Options) {
  const parent = canvas.parentElement ?? document.body;
  const tip = document.createElement("div");
  tip.setAttribute("data-disc-angle-hint", "");
  tip.className = "pointer-events-none absolute inset-0 z-10";
  tip.hidden = true;
  parent.appendChild(tip);

  const arrows = ([
    { name: "left", rotation: 180 },
    { name: "right", rotation: 0 },
    { name: "up", rotation: -90 },
    { name: "down", rotation: 90 },
  ] as const).map(({ name, rotation }) => {
    const el = document.createElement("div");
    el.setAttribute("data-disc-arrow", name);
    el.className = "absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2";
    el.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true" style="transform:rotate(${rotation}deg);filter:drop-shadow(0 1px 1px rgba(0,0,0,.55))"><path d="M5 12h14M13 6l6 6-6 6" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    tip.appendChild(el);
    return { name, el, x: 0, y: 0 };
  });
  const tooltip = document.createElement("div");
  tooltip.setAttribute("role", "tooltip");
  tooltip.className = "absolute z-20 -translate-x-1/2 whitespace-nowrap rounded-md bg-desk/90 px-2 py-1 text-xs text-ink";
  tooltip.hidden = true;
  tip.appendChild(tooltip);
  let pointer: { x: number; y: number } | null = null;
  let touchArrow: string | null = null;
  let touchTimer = 0;
  let touchUntil = 0;

  let handler: ThrowHandler | null = null;
  const touchRange = { x: 70, y: 64 };
  let hovered = false;
  let drag: {
    id: number;
    x: number;
    y: number;
    hyzer: number;
    nose: number;
    lastHyzer: number;
    lastNose: number;
    hand: number;
    moved: boolean;
    restore: boolean;
    arrow: typeof arrows[number]["name"] | null;
  } | null = null;
  let restoreTimer = 0;

  function available() {
    const s = handler?.guide?.settings;
    return Boolean(s && !s.needsDisc && !disabled() && disc.visible &&
      !parent.hasAttribute("data-exploring") && !parent.closest("[data-exploring]"));
  }

  let menuWasActive = false;
  function beforeDown() {
    menuWasActive = menuActive();
  }

  function arrowAt(e: PointerEvent) {
    if (tip.hidden || e.target !== canvas || overDisc(e)) return null;
    const rect = canvas.getBoundingClientRect();
    const tolerance = e.pointerType === "touch" ? 16 : 13;
    let best: typeof arrows[number] | null = null;
    let distance = Infinity;
    for (const arrow of arrows) {
      const dx = Math.abs(e.clientX - rect.left - arrow.x);
      const dy = Math.abs(e.clientY - rect.top - arrow.y);
      if (dx <= tolerance && dy <= tolerance && Math.hypot(dx, dy) < distance) {
        best = arrow;
        distance = Math.hypot(dx, dy);
      }
    }
    return best;
  }

  function down(e: PointerEvent) {
    if (drag || !available() || (e.pointerType === "mouse" && e.button !== 0)) return;
    const arrow = arrowAt(e);
    if (!arrow && !overDisc(e)) return;
    if (e.pointerType !== "mouse" && !e.isPrimary) return;
    const s = handler!.guide!.settings;
    drag = {
      id: e.pointerId, x: e.clientX, y: e.clientY,
      hyzer: s.hyzer, nose: s.nose, lastHyzer: s.hyzer, lastNose: s.nose,
      hand: s.style === "forehand" ? -1 : 1,
      moved: false, restore: menuWasActive,
      arrow: arrow?.name ?? null,
    };
    discAngleEvents.add(e);
  }

  function move(e: PointerEvent) {
    pointer = e.pointerType !== "touch" && e.target === canvas ? { x: e.clientX, y: e.clientY } : null;
    if (!drag) {
      hovered = e.pointerType !== "touch" && available() && (overDisc(e) || Boolean(arrowAt(e)));
      if (hovered) canvas.style.cursor = "grab";
      return;
    }
    if (e.pointerId !== drag.id) return;
    if (!available() || (e.pointerType === "mouse" && e.buttons === 0)) {
      finish(e);
      return;
    }
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 8) return;
    drag.moved = true;
    canvas.style.cursor = "grabbing";
    const verticalArrow = drag.arrow === "up" || drag.arrow === "down";
    const horizontalArrow = drag.arrow === "left" || drag.arrow === "right";
    const hyzer = verticalArrow ? drag.hyzer : Math.max(-45, Math.min(45, Math.round(drag.hyzer + dx * drag.hand / 3)));
    const nose = horizontalArrow ? drag.nose : Math.max(-10, Math.min(15, Math.round(drag.nose - dy / 5)));
    if (hyzer !== drag.lastHyzer || nose !== drag.lastNose) {
      drag.lastHyzer = hyzer;
      drag.lastNose = nose;
      handler?.guide?.change({ hyzer, nose });
    }
  }

  function finish(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    const previous = drag;
    drag = null;
    hovered = false;
    canvas.style.cursor = "";
    if (previous.arrow && !previous.moved && e.type === "pointerup" && available()) {
      const arrow = previous.arrow;
      if (arrow === "left" || arrow === "right") {
        const hyzer = Math.max(-45, Math.min(45, previous.hyzer + (arrow === "left" ? -5 : 5) * previous.hand));
        handler?.guide?.change({ hyzer });
      } else {
        const nose = Math.max(-10, Math.min(15, previous.nose + (arrow === "up" ? 1 : -1)));
        handler?.guide?.change({ nose });
      }
    }
    if ((previous.moved || previous.arrow) && previous.restore && e.type !== "pointercancel") {
      window.clearTimeout(restoreTimer);
      restoreTimer = window.setTimeout(() => {
        if (available()) parent.dispatchEvent(new CustomEvent("smdg:show-throw-menu"));
      }, 0);
    }
  }

  function leave() {
    hovered = false;
    pointer = null;
  }

  function touch(e: PointerEvent) {
    if (e.pointerType !== "touch") return;
    touchArrow = null;
    window.clearTimeout(touchTimer);
    const canvasRect = canvas.getBoundingClientRect();
    const center = disc.getWorldPosition(new THREE.Vector3()).project(camera);
    const near = Math.abs(e.clientX - canvasRect.left - (center.x + 1) / 2 * canvas.clientWidth) <= touchRange.x &&
      Math.abs(e.clientY - canvasRect.top - (center.y + 1) / 2 * canvas.clientHeight) <= touchRange.y;
    touchUntil = available() && e.target === canvas && (near || overDisc(e)) ? Date.now() + 3000 : 0;
    if (tip.hidden || e.target !== canvas) return;
    const rect = canvas.getBoundingClientRect();
    const arrow = arrows.find((a) => Math.hypot(e.clientX - rect.left - a.x, e.clientY - rect.top - a.y) <= 16);
    if (arrow) {
      touchArrow = arrow.name;
      touchTimer = window.setTimeout(() => { touchArrow = null; }, 2000);
    }
  }

  function render() {
    if (drag && !available()) {
      drag = null;
      canvas.style.cursor = "";
    }
    const dragging = Boolean(drag?.moved);
    const overlayOpen = [...parent.querySelectorAll<HTMLElement>("[data-disc-bag], [data-sign-preview], [role=dialog]")]
      .some((el) => !el.hidden);
    if (!handler?.guide || handler.guide.settings.needsDisc || disabled() || !disc.visible ||
        parent.hasAttribute("data-exploring") || parent.closest("[data-exploring]") ||
        (overlayOpen && !dragging)) {
      tip.hidden = true;
      return;
    }
    const world = disc.getWorldPosition(new THREE.Vector3());
    const p = world.clone().project(camera);
    if (p.z < -1 || p.z > 1) {
      tip.hidden = true;
      return;
    }
    tip.hidden = dragging;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const x = (p.x + 1) / 2 * width;
    const y = (1 - p.y) / 2 * height;
    const edge = world.clone().add(new THREE.Vector3(0.27, 0, 0).applyQuaternion(camera.quaternion)).project(camera);
    const radius = Math.abs((edge.x - p.x) / 2 * width);
    const horizontal = Math.max(28, radius + 14);
    const vertical = Math.max(22, radius * 0.55 + 14);
    const offsets = {
      left: [-horizontal, 0],
      right: [horizontal, 0],
      up: [0, -vertical],
      down: [0, vertical],
    };
    const rect = canvas.getBoundingClientRect();
    touchRange.x = horizontal + 42;
    touchRange.y = vertical + 42;
    const near = pointer && Math.hypot(
      (pointer.x - rect.left - x) / (horizontal + 30),
      (pointer.y - rect.top - y) / (vertical + 30),
    ) <= 1;
    tip.hidden = dragging || !(near || Date.now() < touchUntil);
    let active: typeof arrows[number] | undefined;
    for (const arrow of arrows) {
      const [dx, dy] = offsets[arrow.name];
      arrow.x = x + dx;
      arrow.y = y + dy;
      arrow.el.style.left = `${canvas.offsetLeft + arrow.x}px`;
      arrow.el.style.top = `${canvas.offsetTop + arrow.y}px`;
      const over = pointer && Math.abs(pointer.x - rect.left - arrow.x) <= 13 &&
        Math.abs(pointer.y - rect.top - arrow.y) <= 13;
      if (over || touchArrow === arrow.name) active = arrow;
      arrow.el.style.opacity = over || touchArrow === arrow.name ? "1" : "0.65";
    }
    tooltip.hidden = !active || dragging;
    if (active && !dragging) {
      const settings = getState().settings;
      const hyzer = settings?.hyzer ?? 0;
      const nose = settings?.nose ?? 0;
      const side = active.name === "left" || active.name === "right";
      let text: string;
      if (side) {
        const delta = (active.name === "left" ? -1 : 1) * (settings?.style === "forehand" ? -1 : 1);
        const current = hyzer === 0 ? "Flat" : hyzer < 0 ? `Hyzer ${-hyzer}°` : `Anhyzer ${hyzer}°`;
        text = `Drag disc ${active.name} for ${delta < 0 ? "hyzer" : "anhyzer"} · ${current}`;
      } else {
        const current = nose === 0 ? "Level" : `${nose < 0 ? "Down" : "Up"} ${Math.abs(nose)}°`;
        text = `Drag disc ${active.name} for nose ${active.name} · ${current}`;
      }
      if (tooltip.textContent !== text) tooltip.textContent = text;
      const half = tooltip.offsetWidth / 2;
      const tx = Math.max(half + 4, Math.min(width - half - 4, active.x));
      const ty = Math.min(height - tooltip.offsetHeight - 4, y + vertical + 16);
      tooltip.style.left = `${canvas.offsetLeft + tx}px`;
      tooltip.style.top = `${canvas.offsetTop + ty}px`;
    }
  }

  window.addEventListener("pointerdown", beforeDown, true);
  parent.addEventListener("pointerdown", down, true);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", finish, true);
  window.addEventListener("pointercancel", finish, true);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("pointerdown", touch);

  return {
    active: () => Boolean(drag?.moved),
    overArrow: (e: PointerEvent) => available() && Boolean(arrowAt(e)),
    onThrow(next: ThrowHandler | null) {
      handler = next;
      if (!next) {
        drag = null;
        hovered = false;
      }
    },
    render,
    dispose() {
      window.clearTimeout(restoreTimer);
      window.removeEventListener("pointerdown", beforeDown, true);
      parent.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish, true);
      window.removeEventListener("pointercancel", finish, true);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("pointerdown", touch);
      window.clearTimeout(touchTimer);
      tip.remove();
    },
  };
}
