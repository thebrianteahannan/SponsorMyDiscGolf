import * as THREE from "three";
import { basketOf, clamp, distance, headingTo, holeBounds, holeLength, pointAlong, type Hole, type Point } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";
import { basketLift } from "@/lib/game/raisedBasket";
import { nearbyTrees, treeShape } from "@/lib/game/treeCollision";
import { formatDistance } from "@/lib/game/units";
import type { SceneState } from "./gameScene";

export function createExploreCamera(canvas: HTMLCanvasElement, hole: Hole, camera: THREE.PerspectiveCamera, root: HTMLElement, onChange: (active: boolean) => void) {
  let active = false;
  let state: SceneState | null = null;
  let route: Point[] = [];
  let routeLength = 0;
  let progress = 0;
  let position: Point = { x: 0, z: 0 };
  let yaw = 0;
  let pitch = -0.03;
  let zoom = 1;
  let origin: Point | null = null;
  const held = new Set<string>();
  const bounds = holeBounds(hole);
  const basket = basketOf(hole);

  const buttonClass = "cursor-pointer rounded-lg bg-desk/85 px-3 py-2 text-sm font-semibold text-ink backdrop-blur";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = buttonClass;
  toggle.textContent = "Explore hole";
  toggle.setAttribute("aria-expanded", "false");

  const panel = document.createElement("div");
  panel.hidden = true;
  panel.setAttribute("role", "group");
  panel.setAttribute("aria-label", "Explore hole");
  panel.style.cssText = "width:210px;max-width:calc(100vw - 24px);max-height:calc(100dvh - 180px);overflow-y:auto;padding:10px;border-radius:10px;background:rgba(10,20,16,.92);color:#f4f1ea;font-size:13px;";

  const status = document.createElement("div");
  status.style.cssText = "font-weight:600;margin-bottom:6px;";
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = "1000";
  slider.step = "1";
  slider.value = "0";
  slider.setAttribute("aria-label", "Move along the hole");
  slider.style.cssText = "display:block;width:100%;accent-color:#3dff6e;touch-action:none;margin:4px 0;";
  const ends = document.createElement("div");
  ends.style.cssText = "display:flex;justify-content:space-between;font-size:11px;opacity:.8;margin-bottom:8px;";
  const startLabel = document.createElement("span");
  startLabel.textContent = "Your lie";
  const endLabel = document.createElement("span");
  endLabel.textContent = "Basket";
  ends.append(startLabel, endLabel);
  panel.append(status, slider, ends);

  function button(text: string, label = text) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.setAttribute("aria-label", label);
    b.style.cssText = "cursor:pointer;min-height:34px;padding:4px 6px;border:1px solid rgba(255,255,255,.25);border-radius:7px;background:rgba(255,255,255,.08);color:inherit;font-size:12px;font-weight:600;touch-action:none;user-select:none;";
    return b;
  }

  function clearTrees(p: Point): Point {
    const q = { x: clamp(p.x, bounds.minX, bounds.maxX), z: clamp(p.z, bounds.minZ, bounds.maxZ) };
    for (const i of nearbyTrees(hole, q.x, q.z)) {
      const t = hole.trees[i];
      const r = treeShape(t.scale, t.pine, t).trunk + 0.35;
      const dx = q.x - t.x, dz = q.z - t.z;
      const d = Math.hypot(dx, dz);
      if (d < r) {
        q.x = t.x + (d > 0.001 ? dx / d : Math.cos(yaw)) * r;
        q.z = t.z + (d > 0.001 ? dz / d : -Math.sin(yaw)) * r;
      }
    }
    const d = distance(q, basket);
    if (d < 1) {
      q.x = basket.x + (d > 0.001 ? (q.x - basket.x) / d : -Math.sin(yaw));
      q.z = basket.z + (d > 0.001 ? (q.z - basket.z) / d : -Math.cos(yaw));
    }
    return q;
  }

  function along(meters: number) {
    return pointAlong(route, routeLength > 0 ? clamp(meters / routeLength, 0, 1) : 0);
  }

  function setProgress(meters: number) {
    progress = clamp(meters, 0, Math.max(0, routeLength - 3));
    position = clearTrees(along(progress));
    const ahead = along(Math.min(routeLength, progress + 8));
    if (distance(position, ahead) > 0.1) yaw = headingTo(position, ahead);
    pitch = -0.03;
  }

  function move(forward: number, right: number) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    position = clearTrees({
      x: position.x + (sin * forward + cos * right),
      z: position.z + (cos * forward - sin * right),
    });
  }

  function setZoom(value: number) {
    zoom = clamp(value, 1, 5);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }

  const movements = document.createElement("div");
  movements.style.cssText = "display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-bottom:8px;";
  const cells: [string, string, string, string][] = [
    ["forward", "Forward", "Move camera forward", "1 / 2"],
    ["left", "← Left", "Move camera left", "2 / 1"],
    ["back", "↓ Back", "Move camera backward", "2 / 2"],
    ["right", "Right →", "Move camera right", "2 / 3"],
  ];
  for (const [direction, text, label, placement] of cells) {
    const b = button(text, label);
    const [row, col] = placement.split(" / ");
    b.style.gridRow = row;
    b.style.gridColumn = col;
    b.style.padding = "4px 2px";
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      held.add(direction);
      step(direction, 0.6);
    });
    const stop = () => held.delete(direction);
    b.addEventListener("pointerup", stop);
    b.addEventListener("pointercancel", stop);
    b.addEventListener("lostpointercapture", stop);
    b.addEventListener("click", (e) => {
      if (e.detail === 0) step(direction, 2);
    });
    movements.append(b);
  }
  panel.append(movements);

  const zoomRow = document.createElement("div");
  zoomRow.style.cssText = "display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:4px;margin-bottom:8px;";
  const zoomOut = button("−", "Zoom out");
  const zoomIn = button("+", "Zoom in");
  const zoomLabel = document.createElement("span");
  zoomLabel.style.cssText = "text-align:center;font-size:12px;";
  zoomOut.addEventListener("click", () => setZoom(zoom / 1.4));
  zoomIn.addEventListener("click", () => setZoom(zoom * 1.4));
  zoomRow.append(zoomOut, zoomLabel, zoomIn);
  panel.append(zoomRow);

  const goBasket = button("Go to basket");
  goBasket.style.cssText += "width:100%;margin-bottom:6px;";
  const back = button("Back to player");
  back.style.cssText += "width:100%;margin-bottom:6px;";
  panel.append(goBasket, back);
  const hint = document.createElement("div");
  hint.textContent = "Drag to look around · Scroll to zoom · WASD to move";
  hint.style.cssText = "font-size:11px;line-height:1.3;opacity:.8;";
  panel.append(hint);
  root.prepend(toggle);
  root.append(panel);

  panel.setAttribute("data-explore-panel", "");
  movements.setAttribute("data-explore-movements", "");
  zoomRow.setAttribute("data-explore-zoom", "");
  goBasket.setAttribute("data-explore-basket", "");
  back.setAttribute("data-explore-back", "");
  hint.setAttribute("data-explore-hint", "");
  const style = document.createElement("style");
  style.textContent = `
    [data-exploring] [aria-label="Launch angle and power"],
    [data-exploring] [data-throw-panel-toggle],
    [data-exploring] [data-game="skills"],
    [data-exploring] [data-disc-choices],
    [data-exploring] [data-disc-throw],
    [data-exploring] [data-angle-controls],
    [data-exploring] [data-disc-angle-hint] { visibility: hidden !important; }
    @media (max-width: 639px) {
      [data-camera-tilt][data-explore-active] { left: 8px; right: 8px !important; top: auto !important; bottom: 72px; }
      [data-explore-panel] { width: 100% !important; display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
      [data-explore-panel][hidden] { display: none; }
      [data-explore-panel] > * { grid-column: 1 / -1; margin-bottom: 0 !important; }
      [data-explore-movements] { grid-template-columns: repeat(4, 1fr) !important; }
      [data-explore-movements] > button { grid-row: 1 !important; grid-column: auto !important; }
      [data-explore-panel] > [data-explore-basket] { grid-column: 1; }
      [data-explore-panel] > [data-explore-back] { grid-column: 2; }
      [data-explore-hint] { display: none; }
    }
  `;
  root.append(style);
  const parent = canvas.parentElement ?? document.body;
  function mark(active: boolean) {
    parent.toggleAttribute("data-exploring", active);
    root.toggleAttribute("data-explore-active", active);
  }

  function step(direction: string, amount: number) {
    if (direction === "forward") move(amount, 0);
    else if (direction === "back") move(-amount, 0);
    else if (direction === "left") move(0, -amount);
    else if (direction === "right") move(0, amount);
  }

  function enter() {
    if (!state || active) return;
    const lie = state.lie;
    let best = Infinity;
    let index = 1;
    for (let i = 1; i < hole.path.length; i++) {
      const a = hole.path[i - 1], b = hole.path[i];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = dx * dx + dz * dz;
      const t = len ? clamp(((lie.x - a.x) * dx + (lie.z - a.z) * dz) / len, 0, 1) : 0;
      const d = Math.hypot(lie.x - a.x - dx * t, lie.z - a.z - dz * t);
      if (d < best) {
        best = d;
        index = i;
      }
    }
    route = [{ ...lie }, ...hole.path.slice(index)];
    routeLength = holeLength({ path: route });
    origin = { ...lie };
    active = true;
    yaw = state.aim * Math.PI / 180;
    pitch = -0.03;
    setProgress(Math.min(2, Math.max(0, routeLength - 3)));
    panel.hidden = false;
    toggle.hidden = true;
    toggle.setAttribute("aria-expanded", "true");
    setZoom(1);
    mark(true);
    onChange(true);
  }

  function exit() {
    if (!active) return;
    active = false;
    held.clear();
    panel.hidden = true;
    toggle.hidden = false;
    toggle.setAttribute("aria-expanded", "false");
    mark(false);
    onChange(false);
  }

  toggle.addEventListener("click", enter);
  back.addEventListener("click", exit);
  goBasket.addEventListener("click", () => {
    setProgress(routeLength - 8);
    yaw = headingTo(position, basket);
    const eye = terrainHeight(hole, position) + 1.7;
    pitch = Math.atan2(terrainHeight(hole, basket) + basketLift(hole) + 1 - eye, Math.max(0.1, distance(position, basket)));
  });
  slider.addEventListener("input", () => {
    setProgress(Number(slider.value) / 1000 * Math.max(0, routeLength - 3));
  });

  const keys: Record<string, string> = {
    KeyW: "forward", ArrowUp: "forward",
    KeyS: "back", ArrowDown: "back",
    KeyA: "left", ArrowLeft: "left",
    KeyD: "right", ArrowRight: "right",
  };
  function keydown(e: KeyboardEvent) {
    if (!active || e.altKey || e.ctrlKey || e.metaKey || !canvas.clientWidth) return;
    const target = e.target;
    if (target instanceof Element && target.closest("input, select, textarea, [contenteditable=true], [role=dialog]")) return;
    const direction = keys[e.code];
    if (!direction) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    held.add(direction);
  }
  function keyup(e: KeyboardEvent) {
    const direction = keys[e.code];
    if (direction) held.delete(direction);
  }
  const clearHeld = () => held.clear();
  window.addEventListener("keydown", keydown, true);
  window.addEventListener("keyup", keyup);
  window.addEventListener("blur", clearHeld);
  for (const type of ["pointerdown", "pointerup", "pointermove"]) {
    panel.addEventListener(type, (e) => e.stopPropagation());
  }

  return {
    active: () => active,
    exit,
    wheel(delta: number) {
      setZoom(zoom * Math.exp(-delta * 0.0015));
    },
    drag(dx: number, dy: number) {
      yaw -= dx * 0.004 / Math.sqrt(zoom);
      pitch = clamp(pitch - dy * 0.004 / Math.sqrt(zoom), -1.2, 1.2);
    },
    apply(desired: THREE.Vector3, look: THREE.Vector3, next: SceneState, delta: number, interrupted: boolean) {
      state = next;
      if (active && (interrupted || next.camera === "overview" || (origin && distance(origin, next.lie) > 0.001))) exit();
      if (!active) return false;
      for (const direction of held) step(direction, 8 * delta);

      let eye = 1.7;
      if (hole.canopy) eye = Math.min(eye, Math.max(0.8, hole.canopy.height - 0.3));
      desired.set(position.x, terrainHeight(hole, position) + eye, -position.z);
      look.set(
        desired.x + Math.sin(yaw) * Math.cos(pitch) * 10,
        desired.y + Math.sin(pitch) * 10,
        desired.z - Math.cos(yaw) * Math.cos(pitch) * 10,
      );

      let best = Infinity, traveled = 0;
      for (let i = 1; i < route.length; i++) {
        const a = route[i - 1], b = route[i];
        const dx = b.x - a.x, dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        const t = len ? clamp(((position.x - a.x) * dx + (position.z - a.z) * dz) / (len * len), 0, 1) : 0;
        const d = Math.hypot(position.x - a.x - dx * t, position.z - a.z - dz * t);
        if (d < best) {
          best = d;
          progress = traveled + len * t;
        }
        traveled += len;
      }
      slider.value = String(Math.round(clamp(progress / Math.max(0.001, routeLength - 3), 0, 1) * 1000));
      const text = `Eye-level view · ${formatDistance(distance(position, basket))} to basket`;
      if (status.textContent !== text) status.textContent = text;
      const z = `${Number(zoom.toFixed(1))}×`;
      if (zoomLabel.textContent !== z) zoomLabel.textContent = z;
      return true;
    },
    dispose() {
      window.removeEventListener("keydown", keydown, true);
      window.removeEventListener("keyup", keyup);
      window.removeEventListener("blur", clearHeld);
      mark(false);
      style.remove();
      toggle.remove();
      panel.remove();
    },
  };
}
