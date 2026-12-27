import * as THREE from "three";
import type { Hole } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";
import type { SceneState } from "./gameScene";
import { createExploreCamera } from "./exploreCamera";

export function createCameraTilt(canvas: HTMLCanvasElement, hole: Hole, camera: THREE.PerspectiveCamera) {
  let lower = 0;
  let tilt = 0;
  let overviewTilt = 0;
  let zoom = 1;
  let previousCamera: SceneState["camera"] = "player";

  const root = document.createElement("div");
  root.setAttribute("data-camera-tilt", "");
  root.style.cssText = "position:absolute;right:12px;top:48%;z-index:15;display:flex;flex-direction:column;align-items:flex-end;gap:6px;";

  const buttonClass = "rounded-lg bg-desk/85 px-3 py-2 text-sm font-semibold text-ink backdrop-blur";
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = buttonClass;
  toggle.textContent = "Tilt view";
  toggle.setAttribute("aria-expanded", "false");

  const panel = document.createElement("div");
  panel.hidden = true;
  panel.setAttribute("role", "group");
  panel.setAttribute("aria-label", "Tilt view");
  panel.style.cssText = "width:210px;max-width:calc(100vw - 24px);padding:10px;border-radius:10px;background:rgba(10,20,16,.9);color:#f4f1ea;font-size:13px;";

  function slider(label: string, min: number, max: number, left: string, right: string, change: (v: number) => void) {
    const wrap = document.createElement("label");
    wrap.style.cssText = "display:block;margin-bottom:10px;";
    const title = document.createElement("span");
    title.textContent = label;
    title.style.cssText = "display:block;font-weight:600;margin-bottom:4px;";
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = "1";
    input.value = "0";
    input.setAttribute("aria-label", label);
    input.style.cssText = "display:block;width:100%;accent-color:#3dff6e;touch-action:none;";
    const ends = document.createElement("span");
    ends.style.cssText = "display:flex;justify-content:space-between;font-size:11px;opacity:.8;";
    const a = document.createElement("span"), b = document.createElement("span");
    a.textContent = left;
    b.textContent = right;
    ends.append(a, b);
    input.addEventListener("input", () => change(Number(input.value)));
    wrap.append(title, input, ends);
    panel.append(wrap);
    return input;
  }

  const height = slider("Lower camera", 0, 100, "Default", "Lowest", (v) => { lower = v / 100; });
  const angle = slider("Tilt angle", -30, 40, "Look down", "Look up", (v) => { tilt = v; });

  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;gap:6px;";
  const low = document.createElement("button");
  low.type = "button";
  low.className = buttonClass;
  low.style.cssText = "flex:1;border:1px solid rgba(255,255,255,.25);";
  low.textContent = "Low view";
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = buttonClass;
  reset.style.cssText = "flex:1;border:1px solid rgba(255,255,255,.25);";
  reset.textContent = "Reset";
  actions.append(low, reset);
  panel.append(actions);
  root.append(toggle, panel);
  (canvas.parentElement ?? document.body).appendChild(root);

  function setOpen(open: boolean) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  }
  toggle.addEventListener("click", () => setOpen(panel.hidden));
  low.addEventListener("click", () => {
    lower = 0.75;
    tilt = 0;
    height.value = "75";
    angle.value = "0";
  });
  reset.addEventListener("click", () => {
    lower = 0;
    tilt = 0;
    height.value = "0";
    angle.value = "0";
    overviewTilt = 0;
    zoom = 1;
    camera.zoom = 1;
    camera.updateProjectionMatrix();
  });

  const explore = createExploreCamera(canvas, hole, camera, root, (active) => {
    toggle.hidden = active;
    if (active) setOpen(false);
    else {
      camera.zoom = Math.max(1, zoom);
      camera.updateProjectionMatrix();
    }
  });

  const wheel = (e: WheelEvent) => {
    if (e.deltaY === 0) return;
    e.preventDefault();
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1);
    if (explore.active()) {
      explore.wheel(delta);
      return;
    }
    zoom = THREE.MathUtils.clamp(zoom * Math.exp(-delta * 0.0015), 0.5, 2.5);
    camera.zoom = Math.max(1, zoom);
    camera.updateProjectionMatrix();
  };
  canvas.addEventListener("wheel", wheel, { passive: false });

  return {
    exploring: () => explore.active(),
    exitExplore: () => explore.exit(),
    drag(deltaY: number, overview: boolean, deltaX = 0) {
      if (explore.active()) {
        explore.drag(deltaX, deltaY);
        return;
      }
      // Dragging up lowers the camera toward the horizon, then looks up.
      let up = -deltaY * 0.15;
      if (overview) {
        overviewTilt = THREE.MathUtils.clamp(overviewTilt + up, -30, 40);
      } else if (up > 0) {
        if (tilt < 0) {
          const step = Math.min(up, -tilt);
          tilt += step;
          up -= step;
        }
        if (up > 0 && lower < 1) {
          const step = Math.min(up, (1 - lower) * 20);
          lower += step / 20;
          up -= step;
        }
        if (up > 0) tilt = Math.min(40, tilt + up);
      } else if (up < 0) {
        let down = -up;
        if (tilt > 0) {
          const step = Math.min(down, tilt);
          tilt -= step;
          down -= step;
        }
        if (down > 0 && lower > 0) {
          const step = Math.min(down, lower * 20);
          lower -= step / 20;
          down -= step;
        }
        if (down > 0) tilt = Math.max(-30, tilt - down);
      }
      height.value = String(Math.round(lower * 100));
      angle.value = String(Math.round(tilt));
    },
    apply(desired: THREE.Vector3, look: THREE.Vector3, state: SceneState, focus: { x: number; y: number; z: number } | null, blocked: boolean, delta = 0, flying = false) {
      root.style.display = state.camera === "overview" ? "none" : "flex";
      if (explore.apply(desired, look, state, delta, blocked || flying)) {
        previousCamera = state.camera;
        return;
      }
      if (state.camera !== previousCamera) {
        overviewTilt = 0;
        previousCamera = state.camera;
      }
      if (blocked) return;

      const a = state.aim * Math.PI / 180;
      const fx = Math.sin(a), fz = Math.cos(a);
      if (lower > 0 && state.camera !== "overview") {
        const anchor = focus ?? state.lie;
        const base = terrainHeight(hole, anchor);
        const forward = focus ? 0 : 1.5 * lower;
        const x = desired.x - Math.cos(a) * 1.1 * lower + fx * forward;
        const z = -desired.z + Math.sin(a) * 1.1 * lower + fz * forward;
        const lowest = Math.max(base + 0.85, terrainHeight(hole, { x, z }) + 0.65);
        const startY = desired.y;
        desired.x = x;
        desired.z = -z;
        desired.y = startY + (Math.min(startY, lowest) - startY) * lower;

        const ahead = { x: anchor.x + fx * 20, z: anchor.z + fz * 20 };
        const levelY = terrainHeight(hole, ahead) + 1.25 + (1 - lower) * 0.6;
        look.x -= Math.cos(a) * 0.3 * lower;
        look.z -= Math.sin(a) * 0.3 * lower;
        look.y += (levelY - look.y) * lower;
      }

      if (zoom < 1) {
        const factor = 1 / zoom;
        const previous = desired.clone();
        if (state.camera === "overview") {
          desired.sub(look).multiplyScalar(factor).add(look);
        } else {
          const anchor = focus ?? state.lie;
          const base = terrainHeight(hole, anchor);
          desired.x = anchor.x + (desired.x - anchor.x) * factor;
          desired.z = -anchor.z + (desired.z + anchor.z) * factor;
          desired.y = base + (desired.y - base) * (1 + (factor - 1) * 0.5);
          if (hole.canopy) desired.y = Math.min(desired.y, Math.max(previous.y, base + hole.canopy.height - 0.45));
          desired.y = Math.max(desired.y, terrainHeight(hole, { x: desired.x, z: -desired.z }) + 0.5);
          look.add(desired.clone().sub(previous));
        }
      }

      const viewTilt = state.camera === "overview" ? overviewTilt : tilt;
      if (viewTilt !== 0) {
        const dx = look.x - desired.x, dy = look.y - desired.y, dz = look.z - desired.z;
        const horizontal = Math.hypot(dx, dz);
        const length = Math.hypot(horizontal, dy);
        if (horizontal > 0.001) {
          const pitch = THREE.MathUtils.clamp(Math.atan2(dy, horizontal) + viewTilt * Math.PI / 180, state.camera === "overview" ? -1.5 : -1.2, 1.2);
          look.x = desired.x + dx / horizontal * Math.cos(pitch) * length;
          look.z = desired.z + dz / horizontal * Math.cos(pitch) * length;
          look.y = desired.y + Math.sin(pitch) * length;
        }
      }
    },
    dispose() {
      canvas.removeEventListener("wheel", wheel);
      explore.dispose();
      root.remove();
    },
  };
}
