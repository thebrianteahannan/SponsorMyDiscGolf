import * as THREE from "three";
import { SHORT_GAME, THROW_TYPES, type ThrowHandler } from "@/lib/game/shortGame";
import { DISCS, flightFor, flightLabel } from "@/lib/game/physics";
import { createGuidedThrowMenu } from "./guidedThrowMenu";
import { FT } from "@/lib/game/holes";
import { throwUiFloor } from "./throwUiFloor";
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

  const selectedDisc = document.createElement("button");
  selectedDisc.type = "button";
  selectedDisc.setAttribute("aria-label", "Change selected disc");
  selectedDisc.title = "Open disc bag to change disc";
  selectedDisc.className = "col-span-6 flex cursor-pointer items-center gap-2 rounded-lg border border-line px-2 py-1.5 text-left text-ink hover:border-neon focus-visible:outline-2 focus-visible:outline-neon";
  const swatch = document.createElement("span");
  swatch.setAttribute("aria-hidden", "true");
  swatch.className = "h-5 w-5 shrink-0 rounded-full border-2 border-black/20";
  const discName = document.createElement("span");
  discName.className = "shrink-0 text-xs font-semibold";
  const discDetails = document.createElement("span");
  discDetails.className = "min-w-0 flex-1 text-[11px] capitalize text-muted";
  const changeDisc = document.createElement("span");
  changeDisc.className = "shrink-0 text-[11px] font-semibold text-neon";
  changeDisc.textContent = "Change";
  const discText = document.createElement("span");
  discText.className = "flex min-w-0 flex-1 flex-col leading-tight";
  discText.append(discName, discDetails);
  selectedDisc.append(swatch, discText, changeDisc);
  selectedDisc.addEventListener("click", () => {
    if (unavailable()) return;
    selectedDisc.dispatchEvent(new CustomEvent("smdg:open-disc-bag", { bubbles: true }));
    hide();
  });
  menu.appendChild(selectedDisc);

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
  const lineUpButtons = ([
    { mode: "manual", label: "Line up manually" },
    { mode: "recommended", label: "Recommend a line" },
  ] as const).map(({ mode, label }) => {
    const choice = document.createElement("button");
    choice.type = "button";
    choice.textContent = label;
    choice.className = "col-span-6 cursor-pointer rounded-lg border border-neon bg-neon/15 px-1 py-2 text-xs font-semibold text-neon hover:bg-neon hover:text-desk focus-visible:outline-2 focus-visible:outline-neon disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-neon/15 disabled:hover:text-neon";
    choice.addEventListener("click", () => {
      if (unavailable() || handler?.discSettings?.needsDisc || !handler?.lineUp) return;
      handler.lineUp(mode);
      hide();
      lastActivity = Date.now();
    });
    menu.appendChild(choice);
    return choice;
  });
  menu.appendChild(menuThrow);

  let autoOpenAt = 0;
  let pointerHeld = false;
  function trackPointer(e: PointerEvent) {
    pointerHeld = e.type === "pointerdown";
  }
  function releasePointer() {
    pointerHeld = false;
  }
  document.addEventListener("pointerdown", trackPointer, true);
  document.addEventListener("pointerup", trackPointer, true);
  document.addEventListener("pointercancel", trackPointer, true);
  window.addEventListener("blur", releasePointer);
  const guided = createGuidedThrowMenu({
    menu,
    unavailable: () => unavailable(),
    close: () => {
      hide();
      lastActivity = Date.now();
    },
    throwDisc: () => click(),
    open: () => showPinned(),
  });

  function needsLineUp() {
    return Boolean(handler?.lineUp && (!handler.linedUp || (handler.guide && !guided.ready())));
  }

  function showChoices() {
    return Boolean(handler?.select || handler?.selectType);
  }

  function inControls(target: EventTarget | null) {
    return target === button || (target instanceof Node && menu.contains(target)) || (target instanceof Element && Boolean(target.closest(canvas.clientWidth >= 700 ? '[data-signup-reminder], [aria-label="Launch angle and power"]' : "[data-signup-reminder]")));
  }

  let handler: ThrowHandler | null = null;
  let visible = false;
  let timer = 0;
  let touchStart: { x: number; y: number } | null = null;
  let anchor: { x: number; y: number } | null = null;
  let idleShown = false;
  let lastActivity = Date.now();

  function hide() {
    window.clearTimeout(timer);
    idleShown = false;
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
    if (e.target !== canvas || unavailable() || (handler?.discSettings?.needsDisc && !handler.guide)) return false;
    const rect = canvas.getBoundingClientRect();
    const b = bounds();
    if (!b.visible) return false;
    const dx = (e.clientX - rect.left - b.x) / b.rx;
    const dy = (e.clientY - rect.top - b.y) / b.ry;
    return dx * dx + dy * dy <= 1;
  }

  function render() {
    if (autoOpenAt && Date.now() >= autoOpenAt && !unavailable()) {
      const otherOverlay = [...parent.querySelectorAll<HTMLElement>("[data-disc-bag], [data-sign-preview], [data-angle-controls], [role=dialog]")]
        .some((el) => !el.hidden);
      if (!otherOverlay) {
        autoOpenAt = 0;
        showPinned();
      }
    }
    const throwOverlay = [...parent.querySelectorAll<HTMLElement>("[data-disc-bag], [data-sign-preview], [role=dialog]")]
      .some((el) => !el.hidden);
    const throwBlocked = unavailable() || throwOverlay || pointerHeld ||
      Boolean(document.querySelector('#game-fullscreen-drawer[data-open="true"]')) ||
      Boolean(parent.closest("[data-exploring]") || parent.querySelector("[data-exploring]"));
    if (guided.throwPromptDue(throwBlocked)) showPinned();
    if (!visible) return;
    if (unavailable()) {
      hide();
      return;
    }
    const b = bounds();
    if (!b.visible && !(idleShown && anchor)) {
      hide();
      return;
    }
    const width = canvas.clientWidth;
    if (!anchor) anchor = { x: b.x, y: b.top - 10 };
    const needsDisc = Boolean(handler?.discSettings?.needsDisc);
    const choosingLine = needsLineUp();
    menuThrow.hidden = choosingLine;
    for (const choice of lineUpButtons) {
      choice.hidden = !choosingLine;
      choice.disabled = needsDisc;
    }
    const label = needsDisc ? "Select a disc" : handler?.putting ? "Putt" : "Throw";
    for (const control of [button, menuThrow]) {
      control.disabled = needsDisc;
      control.style.opacity = needsDisc ? "0.5" : "";
      control.style.cursor = needsDisc ? "not-allowed" : "";
      if (control.textContent !== label) {
        control.textContent = label;
        control.setAttribute("aria-label", needsDisc ? "Select a disc" : handler?.putting ? "Putt disc" : "Throw disc");
      }
    }
    if (handler?.guide && guided.ready() && !choosingLine) {
      menu.hidden = true;
      button.hidden = false;
      const bw = button.offsetWidth;
      const bh = button.offsetHeight;
      let x = Math.max(bw / 2 + 4, Math.min(width - bw / 2 - 4, b.x));
      let bottom = b.y + Math.max(22, b.rx * 0.55 + 14) + 18 + bh;
      if (bottom > throwUiFloor(canvas)) bottom = b.top - 32;
      const panel = parent.querySelector<HTMLElement>('[aria-label="Launch angle and power"]');
      if (panel) {
        const rect = canvas.getBoundingClientRect();
        const pr = panel.getBoundingClientRect();
        if (x - bw / 2 < pr.right - rect.left && bottom > pr.top - rect.top && bottom - bh < pr.bottom - rect.top) {
          x = Math.min(width - bw / 2 - 4, pr.right - rect.left + bw / 2 + 6);
        }
      }
      bottom = Math.max(bh + 4, Math.min(throwUiFloor(canvas), bottom));
      button.style.left = `${canvas.offsetLeft + x}px`;
      button.style.top = `${canvas.offsetTop + bottom}px`;
      return;
    }
    if (showChoices()) {
      button.hidden = true;
      menu.hidden = false;
      if (handler?.guide) {
        menu.style.maxHeight = `${Math.max(100, throwUiFloor(canvas) - 8)}px`;
        menu.style.overflowY = "auto";
        guided.render();
        const half = menu.offsetWidth / 2;
        const x = Math.max(half + 4, Math.min(width - half - 4, anchor.x));
        const y = Math.max(menu.offsetHeight + 4, Math.min(throwUiFloor(canvas), anchor.y));
        menu.style.left = `${canvas.offsetLeft + x}px`;
        menu.style.top = `${canvas.offsetTop + y}px`;
        menu.dispatchEvent(new Event("smdg:position-throw-menu", { bubbles: true }));
        return;
      }
      const current = handler?.discSettings;
      selectedDisc.hidden = !current || !handler?.selectDisc;
      if (current) {
        const chosen = DISCS.find((d) => d.id === current.discId) ?? DISCS[0];
        const color = current.needsDisc ? "transparent" : current.color ?? chosen.color;
        const details = current.needsDisc ? "Choose a disc" : `${current.stability} · ${flightLabel(flightFor(chosen, current.stability))}`;
        discDetails.style.textTransform = current.needsDisc ? "none" : "";
        const name = current.needsDisc ? "No disc selected" : chosen.type;
        if (discName.textContent !== name) discName.textContent = name;
        if (discDetails.textContent !== details) discDetails.textContent = details;
        if (swatch.dataset.color !== color) {
          swatch.dataset.color = color;
          swatch.style.backgroundColor = color;
        }
      }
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
      const y = Math.max(menu.offsetHeight + 4, Math.min(throwUiFloor(canvas), anchor.y));
      menu.style.left = `${canvas.offsetLeft + x}px`;
      menu.style.top = `${canvas.offsetTop + y}px`;
      return;
    }
    menu.hidden = true;
    const x = Math.max(48, Math.min(width - 48, anchor.x));
    const y = Math.max(42, Math.min(throwUiFloor(canvas), anchor.y));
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
    if (e.pointerType === "touch" || (e.target instanceof Element && e.target.closest(canvas.clientWidth >= 700 ? '[data-signup-reminder], [aria-label="Launch angle and power"]' : "[data-signup-reminder]"))) return;
    if (unavailable()) {
      hide();
      return;
    }
    if (inControls(e.target) || overDisc(e)) {
      idleShown = false;
      show();
      return;
    }
    if (visible && idleShown) return;
    if (visible) {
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
    const canChangeLine = e.button === 0 && Boolean(handler?.guide) && guided.ready();
    touchStart = (e.pointerType === "touch" || canChangeLine) && overDisc(e) ? { x: e.clientX, y: e.clientY } : null;
    hide();
  }

  function up(e: PointerEvent) {
    if (!touchStart) return;
    const moved = Math.hypot(e.clientX - touchStart.x, e.clientY - touchStart.y);
    touchStart = null;
    if (moved < 8 && overDisc(e)) {
      timer = window.setTimeout(() => {
        if (unavailable()) return;
        if (handler?.guide && guided.ready()) {
          guided.changeLine();
          showPinned();
        } else show();
      }, 10);
    }
  }

  function leave(e: PointerEvent) {
    if (e.pointerType === "touch" || idleShown) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, 200);
  }

  function enter() {
    window.clearTimeout(timer);
  }

  function click() {
    if (unavailable() || handler?.discSettings?.needsDisc || needsLineUp()) return;
    guided.cancelThrowPrompt();
    hide();
    handler?.();
  }

  const activityEvents = ["pointermove", "pointerdown", "keydown", "input", "wheel", "touchstart"] as const;
  function activity(e: Event) {
    lastActivity = Date.now();
    if (idleShown && (e.type === "pointerdown" || e.type === "keydown") && !inControls(e.target)) {
      hide();
    }
  }
  for (const event of activityEvents) document.addEventListener(event, activity, true);

  const idleTimer = window.setInterval(() => {
    const otherOverlay = [...parent.querySelectorAll<HTMLElement>("[data-disc-bag], [data-sign-preview], [data-angle-controls], [role=dialog]")]
      .some((el) => !el.hidden);
    const drawerOpen = Boolean(document.querySelector('#game-fullscreen-drawer[data-open="true"]'));
    if (unavailable() || otherOverlay || drawerOpen || document.hidden) {
      lastActivity = Date.now();
      return;
    }
    if (visible || (handler?.discSettings?.needsDisc && !handler.guide) || Date.now() - lastActivity < 5000) return;
    const b = bounds();
    if (!b.visible || b.x < 0 || b.x > canvas.clientWidth || b.y < 0 || b.y > canvas.clientHeight) return;
    idleShown = true;
    show();
  }, 500);

  function showPinned(e?: Event) {
    if (unavailable()) return;
    const b = bounds();
    anchor = b.visible && b.x >= 0 && b.x <= canvas.clientWidth && b.y >= 0 && b.y <= canvas.clientHeight
      ? null
      : { x: canvas.clientWidth / 2, y: (canvas.clientHeight + 200) / 2 };
    idleShown = true;
    show();
    if (visible) e?.preventDefault();
  }

  button.addEventListener("click", click);
  parent.addEventListener("smdg:open-disc-bag", hide);
  parent.addEventListener("smdg:open-game-popup", hide);
  parent.addEventListener("smdg:show-throw-menu", showPinned);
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
      guided.sync(next);
      if (guided.takeNewTurn()) {
        hide();
        autoOpenAt = next?.guide && !next.discSettings?.needsDisc && next.guide.remaining > 5 * FT + 0.0001 ? Date.now() + 600 : 0;
      }
      if (!next) {
        autoOpenAt = 0;
        guided.cancelThrowPrompt();
        hide();
      }
    },
    render,
    dispose() {
      hide();
      window.clearInterval(idleTimer);
      document.removeEventListener("pointerdown", trackPointer, true);
      document.removeEventListener("pointerup", trackPointer, true);
      document.removeEventListener("pointercancel", trackPointer, true);
      window.removeEventListener("blur", releasePointer);
      for (const event of activityEvents) document.removeEventListener(event, activity, true);
      button.removeEventListener("click", click);
      parent.removeEventListener("smdg:open-disc-bag", hide);
      parent.removeEventListener("smdg:open-game-popup", hide);
      parent.removeEventListener("smdg:show-throw-menu", showPinned);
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
