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
import type { DiscRecommendation } from "@/lib/game/recommendDisc";
import type { ThrowGuide } from "@/lib/game/lineUp";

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
  bag.userData.discs = visibleDiscs.map((id, i) => {
    const disc = DISCS.find((d) => d.id === id)!;
    const mesh = add(discGeometry, disc.color, 0, 0.57 + (i % 2) * 0.025, -0.19 + i * 0.062);
    mesh.rotation.x = Math.PI / 2 + (i - 3) * 0.035;
    mesh.userData.baseY = mesh.position.y;
    return mesh;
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
  let returnToThrow = false;
  let recommended: { lie: ThrowGuide["lie"]; wind: ThrowGuide["wind"]; skill: ThrowHandler["skill"]; value: DiscRecommendation } | null = null;

  function recommendation() {
    const guide = handler?.guide;
    if (!guide) return null;
    if (!recommended || recommended.lie !== guide.lie || recommended.wind !== guide.wind || recommended.skill !== handler?.skill) {
      recommended = { lie: guide.lie, wind: guide.wind, skill: handler?.skill, value: guide.recommend() };
    }
    return recommended.value;
  }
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
    returnToThrow = false;
    if (title.firstChild) title.firstChild.textContent = "Your disc bag";
  }

  function choose(patch: { discId?: string; stability?: Stability }) {
    if (unavailable()) return;
    handler?.selectDisc?.(patch);
    if (handler?.guide && patch.discId) {
      hide();
      window.setTimeout(() => parent.dispatchEvent(new CustomEvent("smdg:show-throw-menu")), 0);
      return;
    }
    if ((pinnedAnchor || touchOpened) && patch.discId) {
      const reopen = returnToThrow;
      hide();
      if (reopen) window.setTimeout(() => parent.dispatchEvent(new CustomEvent("smdg:show-throw-menu")), 0);
    }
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
    const badge = document.createElement("span");
    badge.className = "mt-0.5 block text-[11px] font-semibold text-neon group-hover:text-desk";
    badge.hidden = true;
    text.append(name, details, badge);
    button.append(swatch, text);
    button.addEventListener("click", () => choose({ discId: disc.id }));
    grid.appendChild(button);
    return { button, disc, flight, distance, badge };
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
    if (e.target !== canvas || unavailable() || !bag.visible) return false;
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
    const suggestion = recommendation();
    const key = `${getDistanceUnit()}|${current?.needsDisc}|${current?.discId}|${stability}|${skill?.id}|${skill?.name}|${skill?.maxDrive}|${throwStyle}|${suggestion?.discId}|${suggestion?.stability}`;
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
        const suggested = suggestion?.stability === item.stability;
        item.button.textContent = suggested ? `${item.stability} ★` : item.stability;
        item.button.title = suggested ? "Recommended stability" : "";
        item.button.setAttribute("aria-label", suggested ? `${item.stability}, recommended` : item.stability);
      }
      const distances = skill ? discDistances(skill, stability, throwStyle) : null;
      estimate.textContent = skill ? `Estimated air distance · ${skill.name}` : "";
      estimate.hidden = !skill;
      for (const item of choices) {
        const active = !current?.needsDisc && item.disc.id === current?.discId;
        const suggested = suggestion?.discId === item.disc.id;
        item.button.className = `${suggested && !active ? style(false).replace("border-line", "border-neon") : style(active)} group flex items-center gap-2 text-left`;
        item.badge.hidden = !suggested;
        if (suggested && suggestion) {
          item.badge.textContent = suggestion.stability === stability
            ? "★ Recommended"
            : `★ Recommended: ${suggestion.stability[0].toUpperCase()}${suggestion.stability.slice(1)}`;
        }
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

  function down(e: PointerEvent) {
    if (menu.contains(e.target as Node)) return;
    if (overBag(e)) {
      e.stopImmediatePropagation();
      touchStart = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
      return;
    }
    touchStart = null;
    hide();
  }

  function up(e: PointerEvent) {
    if (!touchStart) return;
    const moved = Math.hypot(e.clientX - touchStart.x, e.clientY - touchStart.y);
    touchStart = null;
    if (moved < 8 && overBag(e)) {
      e.stopImmediatePropagation();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!unavailable()) {
          touchOpened = true;
          close.hidden = false;
          show();
        }
      }, 10);
    }
  }

  function open(e: Event) {
    if (unavailable() || !(e.target instanceof Element)) return;
    const panel = e.target.closest('[aria-label="Launch angle and power"]');
    const source = panel ?? e.target.closest("[data-disc-choices]") ?? e.target;
    returnToThrow = Boolean(e.target.closest("[data-disc-choices]"));
    const rect = canvas.getBoundingClientRect();
    const s = source.getBoundingClientRect();
    pinnedAnchor = {
      left: s.left - rect.left,
      right: s.right - rect.left,
      top: s.top - rect.top,
      bottom: s.bottom - rect.top,
      panel: Boolean(panel),
    };
    if (title.firstChild) title.firstChild.textContent = handler?.discSettings?.needsDisc ? "Choose your disc" : "Your disc bag";
    close.hidden = false;
    mobileLayout = null;
    show();
  }

  function outside(e: PointerEvent) {
    if (visible && !parent.contains(e.target as Node)) hide();
  }

  function key(e: KeyboardEvent) {
    if (visible && e.key === "Escape") hide();
  }

  parent.addEventListener("smdg:open-disc-bag", open);
  parent.addEventListener("smdg:show-throw-menu", hide);
  parent.addEventListener("smdg:open-game-popup", hide);
  document.addEventListener("pointerdown", outside);
  window.addEventListener("keydown", key);

  parent.addEventListener("pointerdown", down, true);
  parent.addEventListener("pointerup", up, true);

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
      parent.removeEventListener("pointerdown", down, true);
      parent.removeEventListener("pointerup", up, true);
      parent.removeEventListener("smdg:open-disc-bag", open);
      parent.removeEventListener("smdg:show-throw-menu", hide);
      parent.removeEventListener("smdg:open-game-popup", hide);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", key);
      menu.remove();
    },
  };
}
