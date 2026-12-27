import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DISCS, flightFor, flightLabel, type Stability } from "@/lib/game/physics";
import { createTeeSigns } from "./teeSigns";
import { terrainHeight } from "@/lib/game/terrain";
import type { PlayerSkill } from "@/lib/game/skills";
import { headingTo, teeOf, type Hole } from "@/lib/game/holes";
import type { ThrowHandler } from "@/lib/game/shortGame";
import { discDistances } from "@/lib/game/discDistances";
import { formatFeet, getDistanceUnit } from "@/lib/game/units";

type Options = {
  scene: THREE.Object3D;
  hole: Hole;
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  disabled: () => boolean;
  dragging: () => boolean;
};

export function attachDiscBag({ scene, hole, canvas, camera, disabled, dragging }: Options) {
  const parent = canvas.parentElement ?? document.body;
  const bag = new THREE.Group();
  bag.name = "disc-bag";
  const tee = teeOf(hole);
  const heading = headingTo(tee, hole.path[1]);
  const rx = Math.cos(heading), rz = -Math.sin(heading);
  let offset = 1.4;
  const overlapsPad = (d: number) => Math.abs(rx * d) < 1.25 && Math.abs(rz * d) < 2;
  while (overlapsPad(offset) && offset < 3) offset += 0.05;
  bag.position.set(tee.x + rx * offset, terrainHeight(hole, { x: tee.x + rx * offset, z: tee.z + rz * offset }), -(tee.z + rz * offset));
  bag.rotation.y = -heading;
  scene.add(bag);

  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const material = (color: string) => {
    let m = materials.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
      materials.set(color, m);
    }
    return m;
  };
  const add = (geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    bag.add(mesh);
    return mesh;
  };

  add(new RoundedBoxGeometry(0.76, 0.62, 0.52, 3, 0.09), "#243b53", 0, 0.32, 0);
  add(new RoundedBoxGeometry(0.70, 0.04, 0.45, 2, 0.015), "#111820", 0, 0.625, 0);
  add(new RoundedBoxGeometry(0.58, 0.30, 0.12, 3, 0.05), "#315575", 0, 0.25, 0.29);
  add(new THREE.BoxGeometry(0.48, 0.018, 0.025), "#d5d9dc", 0, 0.37, 0.35);
  for (const side of [-1, 1]) {
    add(new RoundedBoxGeometry(0.14, 0.32, 0.36, 2, 0.05), "#1b2d40", side * 0.41, 0.22, 0);
    add(new RoundedBoxGeometry(0.08, 0.50, 0.07, 2, 0.025), "#18232e", side * 0.22, 0.32, -0.28);
  }
  add(new THREE.CylinderGeometry(0.065, 0.065, 0.40, 16), "#e8e6dc", 0.43, 0.34, 0);
  add(new THREE.CylinderGeometry(0.04, 0.05, 0.07, 16), "#20252a", 0.43, 0.575, 0);

  const visibleDiscs = ["driver", "putter", "fairway", "approach", "midrange", "driver-fast", "midrange-glide"];
  const discGeometry = new THREE.CylinderGeometry(0.27, 0.27, 0.025, 40);
  visibleDiscs.forEach((id, i) => {
    const disc = DISCS.find((d) => d.id === id)!;
    const mesh = add(discGeometry, disc.color, 0, 0.57 + (i % 2) * 0.025, -0.19 + i * 0.062);
    mesh.rotation.x = Math.PI / 2 + (i - 3) * 0.035;
  });

  const teeSigns = createTeeSigns(scene, hole);
  let flagPlayer: PlayerSkill | undefined;

  const menu = document.createElement("div");
  menu.setAttribute("role", "group");
  menu.setAttribute("aria-label", "Your disc bag");
  menu.setAttribute("data-disc-bag", "");
  menu.className = "absolute z-30 w-[320px] max-w-[calc(100%-8px)] overflow-y-auto rounded-xl border border-line bg-desk/95 p-2 text-ink shadow-lg";
  menu.hidden = true;
  parent.appendChild(menu);

  const title = document.createElement("div");
  title.textContent = "Your disc bag";
  title.className = "mb-1 flex items-center justify-between px-1 text-sm font-bold";
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "✕";
  close.setAttribute("aria-label", "Close disc bag");
  close.className = "cursor-pointer px-2 py-0.5 text-sm text-muted hover:text-ink";
  close.hidden = true;
  close.addEventListener("click", () => hide());
  title.appendChild(close);
  menu.appendChild(title);
  const estimate = document.createElement("div");
  estimate.className = "mb-2 px-1 text-[11px] text-muted";
  menu.appendChild(estimate);

  const stabilityRow = document.createElement("div");
  stabilityRow.className = "mb-2 grid grid-cols-3 gap-1";
  menu.appendChild(stabilityRow);
  const grid = document.createElement("div");
  grid.className = "grid grid-cols-2 gap-1";
  menu.appendChild(grid);

  let handler: ThrowHandler | null = null;
  let visible = false;
  let timer = 0;
  let lastKey = "";
  let touchStart: { x: number; y: number } | null = null;
  let touchOpened = false;
  let pinnedAnchor: { left: number; right: number; top: number; bottom: number; panel: boolean } | null = null;
  let mobileLayout: string | null = null;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  const unavailable = () => !handler?.selectDisc || disabled() || dragging();

  function hide() {
    window.clearTimeout(timer);
    visible = false;
    menu.hidden = true;
    touchOpened = false;
    pinnedAnchor = null;
    close.hidden = true;
    mobileLayout = null;
  }

  function choose(patch: { discId?: string; stability?: Stability }) {
    if (unavailable()) return;
    handler?.selectDisc?.(patch);
    if (pinnedAnchor && patch.discId) hide();
  }

  const stabilities = (["understable", "stock", "overstable"] as Stability[]).map((stability) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = stability;
    button.addEventListener("click", () => choose({ stability }));
    stabilityRow.appendChild(button);
    return { button, stability };
  });

  const choices = DISCS.map((disc) => {
    const button = document.createElement("button");
    button.type = "button";
    const swatch = document.createElement("span");
    swatch.className = "h-5 w-5 shrink-0 rounded-full border border-white/30";
    swatch.style.backgroundColor = disc.color;
    const text = document.createElement("span");
    const name = document.createElement("span");
    name.className = "block font-semibold";
    name.textContent = disc.type;
    const flight = document.createElement("span");
    flight.className = "block text-[11px] opacity-80";
    const distance = document.createElement("span");
    distance.className = "block text-[11px] font-semibold";
    const details = document.createElement("span");
    details.className = "flex flex-wrap items-baseline gap-x-2";
    details.append(distance, flight);
    text.append(name, details);
    button.append(swatch, text);
    button.addEventListener("click", () => choose({ discId: disc.id }));
    grid.appendChild(button);
    return { button, disc, flight, distance };
  });

  function project(point: THREE.Vector3) {
    const rect = canvas.getBoundingClientRect();
    const p = point.clone().project(camera);
    return {
      x: (p.x + 1) / 2 * rect.width,
      y: (1 - p.y) / 2 * rect.height,
      visible: p.z >= -1 && p.z <= 1,
    };
  }

  function bounds() {
    camera.updateMatrixWorld();
    bag.updateMatrixWorld(true);
    const corners: ReturnType<typeof project>[] = [];
    for (const x of [-0.5, 0.5]) {
      for (const y of [0, 0.88]) {
        for (const z of [-0.32, 0.36]) {
          corners.push(project(bag.localToWorld(new THREE.Vector3(x, y, z))));
        }
      }
    }
    return {
      left: Math.min(...corners.map((p) => p.x)),
      right: Math.max(...corners.map((p) => p.x)),
      top: Math.min(...corners.map((p) => p.y)),
      bottom: Math.max(...corners.map((p) => p.y)),
      visible: corners.every((p) => p.visible),
    };
  }

  function overBag(e: PointerEvent) {
    if (e.target !== canvas || unavailable()) return false;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointer, camera);
    if (raycaster.intersectObject(bag, true).length > 0) return true;
    if (e.pointerType === "touch") {
      const b = bounds();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      return b.visible && x >= b.left - 8 && x <= b.right + 8 && y >= b.top - 8 && y <= b.bottom + 8;
    }
    return false;
  }

  function render() {
    teeSigns.update(flagPlayer);
    if (!visible) return;
    if (unavailable()) {
      hide();
      return;
    }
    const b = bounds();
    if (!b.visible && !pinnedAnchor) {
      hide();
      return;
    }
    menu.hidden = false;
    const current = handler?.discSettings;
    const stability = current?.stability ?? "stock";
    const skill = handler?.skill;
    const throwStyle = handler?.style ?? "backhand";
    const key = `${getDistanceUnit()}|${current?.discId}|${stability}|${skill?.id}|${skill?.name}|${skill?.maxDrive}|${throwStyle}`;
    if (key !== lastKey) {
      lastKey = key;
      const style = (active: boolean) =>
        `cursor-pointer rounded-lg border px-2 py-1.5 text-xs focus-visible:outline-2 focus-visible:outline-neon ${
          active ? "border-neon bg-neon/15 text-neon" : "border-line text-ink hover:bg-neon hover:text-desk"
        }`;
      for (const item of stabilities) {
        const active = item.stability === stability;
        item.button.className = `${style(active)} capitalize`;
        item.button.style.paddingLeft = item.button.style.paddingRight = "2px";
        item.button.style.fontSize = "11px";
        item.button.setAttribute("aria-pressed", String(active));
      }
      const distances = skill ? discDistances(skill, stability, throwStyle) : null;
      estimate.textContent = skill ? `Estimated air distance · ${skill.name}` : "";
      estimate.hidden = !skill;
      for (const item of choices) {
        const active = item.disc.id === current?.discId;
        item.button.className = `${style(active)} flex items-center gap-2 text-left`;
        item.button.setAttribute("aria-pressed", String(active));
        item.flight.textContent = flightLabel(flightFor(item.disc, stability));
        item.distance.textContent = distances ? `About ${formatFeet(distances[item.disc.id])}` : "";
      }
    }
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const mobile = touchOpened || Boolean(pinnedAnchor) || width < 640;
    const layoutKey = `${width}|${height}|${canvas.offsetLeft}|${canvas.offsetTop}`;
    if (mobile && mobileLayout === layoutKey) return;
    menu.style.maxHeight = `${Math.max(100, height - 8)}px`;
    menu.style.width = "";
    const w = menu.offsetWidth, h = menu.offsetHeight;
    let x: number, y: number;
    if (pinnedAnchor) {
      if (pinnedAnchor.panel && pinnedAnchor.right + 8 + w <= width - 4) {
        x = pinnedAnchor.right + 8;
        y = pinnedAnchor.top;
      } else {
        x = (width - w) / 2;
        y = (height - h) / 2;
      }
    } else if (b.right + 8 + w <= width - 4) {
      x = b.right + 8;
      y = b.bottom - h;
    } else if (b.left - 8 - w >= 4) {
      x = b.left - 8 - w;
      y = b.bottom - h;
    } else {
      x = (b.left + b.right) / 2 - w / 2;
      y = b.top - h - 6;
    }
    x = Math.max(4, Math.min(width - w - 4, x));
    y = Math.max(4, Math.min(height - h - 4, y));
    const toggle = canvas.closest("[data-game=scene]")?.parentElement?.parentElement
      ?.querySelector<HTMLElement>('button[aria-controls="game-fullscreen-drawer"][aria-label="Show controls"]');
    menu.style.width = "";
    if (toggle) {
      const rect = canvas.getBoundingClientRect();
      const t = toggle.getBoundingClientRect();
      const left = t.left - rect.left;
      if (t.width && y < t.bottom - rect.top && y + h > t.top - rect.top && x + w > left - 4) {
        const available = left - 8;
        if (available < w) {
          menu.style.width = `${Math.max(200, available)}px`;
          x = 4;
        } else {
          x = left - 4 - w;
        }
      }
    }
    menu.style.left = `${canvas.offsetLeft + x}px`;
    menu.style.top = `${canvas.offsetTop + y}px`;
    mobileLayout = mobile ? layoutKey : null;
  }

  function show() {
    window.clearTimeout(timer);
    visible = true;
    render();
  }

  function laterHide() {
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, 250);
  }

  function move(e: PointerEvent) {
    if (e.pointerType === "touch" || touchOpened || pinnedAnchor) return;
    if (unavailable()) {
      hide();
      return;
    }
    if (menu.contains(e.target as Node) || overBag(e)) {
      show();
      return;
    }
    if (visible) {
      const rect = canvas.getBoundingClientRect();
      const b = bounds();
      const r = menu.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      // Keep the menu open while moving across the gap between the bag and menu.
      const left = Math.min(b.left, r.left - rect.left);
      const right = Math.max(b.right, r.right - rect.left);
      const top = Math.min(b.top, r.top - rect.top);
      const bottom = Math.max(b.bottom, r.bottom - rect.top);
      if (x >= left && x <= right && y >= top && y <= bottom) {
        window.clearTimeout(timer);
        return;
      }
      laterHide();
    }
  }

  function down(e: PointerEvent) {
    if (menu.contains(e.target as Node)) return;
    if (overBag(e)) {
      e.stopImmediatePropagation();
      touchStart = e.pointerType === "touch" ? { x: e.clientX, y: e.clientY } : null;
      if (e.pointerType !== "touch") show();
      return;
    }
    touchStart = null;
    hide();
  }

  function up(e: PointerEvent) {
    if (e.pointerType !== "touch" || !touchStart) return;
    const moved = Math.hypot(e.clientX - touchStart.x, e.clientY - touchStart.y);
    touchStart = null;
    if (moved < 8 && overBag(e)) {
      e.stopImmediatePropagation();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!unavailable()) {
          touchOpened = true;
          show();
        }
      }, 10);
    }
  }

  function leave(e: PointerEvent) {
    if (e.pointerType !== "touch" && !touchOpened && !pinnedAnchor) laterHide();
  }

  function open(e: Event) {
    if (unavailable() || !(e.target instanceof Element)) return;
    const panel = e.target.closest('[aria-label="Launch angle and power"]');
    const source = panel ?? e.target.closest("[data-disc-choices]") ?? e.target;
    const rect = canvas.getBoundingClientRect();
    const s = source.getBoundingClientRect();
    pinnedAnchor = {
      left: s.left - rect.left,
      right: s.right - rect.left,
      top: s.top - rect.top,
      bottom: s.bottom - rect.top,
      panel: Boolean(panel),
    };
    close.hidden = false;
    mobileLayout = null;
    show();
  }

  function outside(e: PointerEvent) {
    if (pinnedAnchor && !parent.contains(e.target as Node)) hide();
  }

  function key(e: KeyboardEvent) {
    if (pinnedAnchor && e.key === "Escape") hide();
  }

  parent.addEventListener("smdg:open-disc-bag", open);
  document.addEventListener("pointerdown", outside);
  window.addEventListener("keydown", key);

  parent.addEventListener("pointermove", move);
  parent.addEventListener("pointerdown", down, true);
  parent.addEventListener("pointerup", up, true);
  parent.addEventListener("pointerleave", leave);

  return {
    active: () => visible,
    onThrow(next: ThrowHandler | null) {
      handler = next;
      if (next?.skill) flagPlayer = next.skill;
      if (!next) hide();
    },
    render,
    dispose() {
      hide();
      teeSigns.dispose();
      parent.removeEventListener("pointermove", move);
      parent.removeEventListener("pointerdown", down, true);
      parent.removeEventListener("pointerup", up, true);
      parent.removeEventListener("pointerleave", leave);
      parent.removeEventListener("smdg:open-disc-bag", open);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", key);
      menu.remove();
    },
  };
}
