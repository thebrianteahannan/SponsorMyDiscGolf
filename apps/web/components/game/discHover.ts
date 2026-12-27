import * as THREE from "three";
import { SHORT_GAME, THROW_TYPES, type ThrowHandler } from "@/lib/game/shortGame";
type Options = {
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  disc: THREE.Object3D;
  disabled: () => boolean;
  dragging: () => boolean;
};

export function attachDiscHover({ canvas, camera, disc, disabled, dragging }: Options) {
  const parent = canvas.parentElement ?? document.body;
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Throw";
  button.setAttribute("aria-label", "Throw disc");
  button.setAttribute("data-disc-throw", "");
  button.className = "absolute z-20 -translate-x-1/2 -translate-y-full cursor-pointer rounded-full bg-neon px-5 py-1.5 text-sm font-bold uppercase tracking-wider text-desk shadow-lg hover:brightness-110 focus-visible:outline-2 focus-visible:outline-neon";
  button.hidden = true;
  parent.appendChild(button);

  const menu = document.createElement("div");
  menu.setAttribute("role", "group");
  menu.setAttribute("aria-label", "Choose a throw");
  menu.setAttribute("data-disc-choices", "");
  menu.className = "absolute z-20 grid w-[276px] max-w-[calc(100%-8px)] -translate-x-1/2 -translate-y-full grid-cols-6 gap-1 rounded-xl border border-line bg-desk/95 p-1.5 shadow-lg";
  menu.hidden = true;
  parent.appendChild(menu);

  const options = [
    ...(["backhand", "forehand"] as const).map((style) => ({
      label: style === "backhand" ? "Backhand" : "Forehand",
      span: "col-span-3",
      active: () => handler?.style === style,
      select: () => handler?.selectStyle?.(style),
    })),
    ...THROW_TYPES.map((option) => ({
      label: option.label,
      span: "col-span-2",
      active: () => handler?.throwType === option.value && (!handler?.putting || !handler.selected),
      select: () => handler?.selectType?.(option.value),
    })),
  ].map((option) => {
    const choice = document.createElement("button");
    choice.type = "button";
    choice.textContent = option.label;
    choice.addEventListener("click", () => {
      if (unavailable()) return;
      option.select();
    });
    menu.appendChild(choice);
    return { choice, ...option };
  });

  const choices = SHORT_GAME.map((option) => {
    const choice = document.createElement("button");
    choice.type = "button";
    choice.textContent = option.label;
    choice.addEventListener("click", () => {
      if (unavailable() || !handler?.select) return;
      handler.select(option.value);
    });
    menu.appendChild(choice);
    return { choice, value: option.value };
  });
  const menuThrow = document.createElement("button");
  menuThrow.type = "button";
  menuThrow.textContent = "Throw";
  menuThrow.setAttribute("aria-label", "Throw disc");
  menuThrow.className = "col-span-6 cursor-pointer rounded-lg bg-neon px-3 py-1.5 text-sm font-bold uppercase tracking-wider text-desk hover:brightness-110 focus-visible:outline-2 focus-visible:outline-neon";
  menuThrow.addEventListener("click", () => click());
  menu.appendChild(menuThrow);

  function showChoices() {
    return Boolean(handler?.select || handler?.selectType);
  }

  function inControls(target: EventTarget | null) {
    return target === button || (target instanceof Node && menu.contains(target));
  }

  let handler: ThrowHandler | null = null;
  let visible = false;
  let timer = 0;
  let touchStart: { x: number; y: number } | null = null;
  let anchor: { x: number; y: number } | null = null;

  function hide() {
    window.clearTimeout(timer);
    visible = false;
    anchor = null;
    button.hidden = true;
    menu.hidden = true;
  }

  function bounds() {
    const rect = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    disc.updateMatrixWorld(true);
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    const p = new THREE.Vector3();
    const center = disc.getWorldPosition(new THREE.Vector3()).project(camera);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      p.set(Math.cos(a) * 0.27, 0, Math.sin(a) * 0.27);
      disc.localToWorld(p).project(camera);
      const x = (p.x + 1) / 2 * rect.width;
      const y = (1 - p.y) / 2 * rect.height;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    return {
      x: (center.x + 1) / 2 * rect.width,
      y: (1 - center.y) / 2 * rect.height,
      rx: Math.max(12, (right - left) / 2 + 5),
      ry: Math.max(12, (bottom - top) / 2 + 5),
      top,
      visible: center.z >= -1 && center.z <= 1,
    };
  }

  function unavailable() {
    return !handler || disabled() || dragging() || !disc.visible;
  }

  function overDisc(e: PointerEvent) {
    if (e.target !== canvas || unavailable()) return false;
    const rect = canvas.getBoundingClientRect();
    const b = bounds();
    if (!b.visible) return false;
    const dx = (e.clientX - rect.left - b.x) / b.rx;
    const dy = (e.clientY - rect.top - b.y) / b.ry;
    return dx * dx + dy * dy <= 1;
  }

  function render() {
    if (!visible) return;
    if (unavailable()) {
      hide();
      return;
    }
    const b = bounds();
    if (!b.visible) {
      hide();
      return;
    }
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!anchor) anchor = { x: b.x, y: b.top - 10 };
    const label = handler?.putting ? "Putt" : "Throw";
    for (const control of [button, menuThrow]) {
      if (control.textContent !== label) {
        control.textContent = label;
        control.setAttribute("aria-label", handler?.putting ? "Putt disc" : "Throw disc");
      }
    }
    if (showChoices()) {
      button.hidden = true;
      menu.hidden = false;
      const selected = handler?.selected;
      const allChoices = [
        ...options.map((o) => ({ choice: o.choice, active: o.active(), span: o.span })),
        ...choices.map(({ choice, value }) => {
          choice.hidden = !handler?.select;
          return { choice, active: selected === value, span: "col-span-3" };
        }),
      ];
      for (const { choice, active, span } of allChoices) {
        const key = active ? "active" : "inactive";
        if (choice.dataset.state !== key) {
          choice.dataset.state = key;
          choice.setAttribute("aria-pressed", String(active));
          choice.className = `${span} cursor-pointer rounded-lg border px-1 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-neon ${
            active ? "border-neon bg-neon/15 text-neon" : "border-line text-ink hover:bg-neon hover:text-desk"
          }`;
        }
      }
      const half = menu.offsetWidth / 2;
      const x = Math.max(half + 4, Math.min(width - half - 4, anchor.x));
      const y = Math.max(menu.offsetHeight + 4, Math.min(height - 4, anchor.y));
      menu.style.left = `${canvas.offsetLeft + x}px`;
      menu.style.top = `${canvas.offsetTop + y}px`;
      return;
    }
    menu.hidden = true;
    const x = Math.max(48, Math.min(width - 48, anchor.x));
    const y = Math.max(42, Math.min(height - 8, anchor.y));
    button.hidden = false;
    button.style.left = `${canvas.offsetLeft + x}px`;
    button.style.top = `${canvas.offsetTop + y}px`;
  }

  function show() {
    window.clearTimeout(timer);
    visible = true;
    render();
  }

  function move(e: PointerEvent) {
    if (e.pointerType === "touch") return;
    if (unavailable()) {
      hide();
      return;
    }
    if (inControls(e.target) || overDisc(e)) {
      show();
      return;
    }
    if (visible) {
      // Allow the pointer to travel from the disc up to the button.
      const rect = canvas.getBoundingClientRect();
      const b = bounds();
      const r = (menu.hidden ? button : menu).getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const left = Math.min(b.x - b.rx, r.left - rect.left) - 4;
      const right = Math.max(b.x + b.rx, r.right - rect.left) + 4;
      const top = Math.min(b.y - b.ry, r.top - rect.top) - 4;
      const bottom = Math.max(b.y + b.ry, r.bottom - rect.top) + 4;
      if (x >= left && x <= right && y >= top && y <= bottom) return;
      hide();
    }
  }

  function down(e: PointerEvent) {
    if (inControls(e.target)) return;
    touchStart = e.pointerType === "touch" && overDisc(e) ? { x: e.clientX, y: e.clientY } : null;
    hide();
  }

  function up(e: PointerEvent) {
    if (e.pointerType !== "touch" || !touchStart) return;
    const moved = Math.hypot(e.clientX - touchStart.x, e.clientY - touchStart.y);
    touchStart = null;
    if (moved < 8 && overDisc(e)) {
      timer = window.setTimeout(() => {
        if (!unavailable()) show();
      }, 10);
    }
  }

  function leave(e: PointerEvent) {
    if (e.pointerType === "touch") return;
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, 200);
  }

  function enter() {
    window.clearTimeout(timer);
  }

  function click() {
    if (unavailable()) return;
    hide();
    handler?.();
  }

  button.addEventListener("click", click);
  parent.addEventListener("pointermove", move, true);
  parent.addEventListener("pointerdown", down, true);
  parent.addEventListener("pointerup", up);
  parent.addEventListener("pointerleave", leave);
  parent.addEventListener("pointerenter", enter);

  return {
    active: () => visible,
    overDisc,
    onThrow(next: ThrowHandler | null) {
      handler = next;
      if (!next) hide();
    },
    render,
    dispose() {
      hide();
      button.removeEventListener("click", click);
      parent.removeEventListener("pointermove", move, true);
      parent.removeEventListener("pointerdown", down, true);
      parent.removeEventListener("pointerup", up);
      parent.removeEventListener("pointerleave", leave);
      parent.removeEventListener("pointerenter", enter);
      button.remove();
      menu.remove();
    },
  };
}
