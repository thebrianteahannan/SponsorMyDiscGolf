import * as THREE from "three";
import type { SceneState } from "./gameScene";
import { discAngleEvents } from "./discAngleDrag";

type Options = {
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  getState: () => SceneState;
  disabled: () => boolean;
  onAim: (aim: number, launch?: number) => void;
  onTilt: (deltaY: number, deltaX?: number) => void;
  exploring?: () => boolean;
};

export function attachAimDrag({ canvas, camera, getState, disabled, onAim, onTilt, exploring }: Options) {
  const raycaster = new THREE.Raycaster();
  let dragging: {
    id: number;
    startX: number;
    startY: number;
    startAngle: number | null;
    startAim: number;
    startLaunch: number | null;
    height: number;
    lieX: number;
    lieZ: number;
    cameraDrag: boolean;
    lastY: number;
    lastX: number;
    moved: boolean;
  } | null = null;

  function angleAt(clientX: number, clientY: number, height: number, lieX: number, lieZ: number) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    camera.updateMatrixWorld();
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
    if (!hit) return null;
    const dx = hit.x - lieX;
    const dz = -hit.z - lieZ;
    if (Math.hypot(dx, dz) < 0.5) return null;
    return (Math.atan2(dx, dz) * 180) / Math.PI;
  }

  function nearestLinePoint(clientX: number, clientY: number) {
    const state = getState();
    const rect = canvas.getBoundingClientRect();
    let best = Infinity;
    let height = 0;
    camera.updateMatrixWorld();
    const project = (x: number, y: number, z: number) => {
      const p = new THREE.Vector3(x, y, -z).project(camera);
      return {
        x: rect.left + ((p.x + 1) / 2) * rect.width,
        y: rect.top + ((1 - p.y) / 2) * rect.height,
        visible: p.z >= -1 && p.z <= 1,
      };
    };
    const frames = state.preview;
    for (let i = 1; i < frames.length; i++) {
      const fa = frames[i - 1];
      const fb = frames[i];
      const a = project(fa.x, fa.y, fa.z);
      const b = project(fb.x, fb.y, fb.z);
      if (!a.visible || !b.visible) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((clientX - a.x) * dx + (clientY - a.y) * dy) / len)) : 0;
      const d = Math.hypot(clientX - (a.x + dx * t), clientY - (a.y + dy * t));
      if (d < best) {
        best = d;
        height = fa.y + (fb.y - fa.y) * t;
      }
    }
    return { near: best <= 24, height };
  }

  function down(e: PointerEvent) {
    if (disabled() || dragging || canvas.hasAttribute("data-sky-drag") || discAngleEvents.has(e) || (e.pointerType === "mouse" && e.button !== 0)) return;
    const state = getState();
    const line = exploring?.() ? { near: false, height: 0 } : nearestLinePoint(e.clientX, e.clientY);
    // Dragging the trajectory keeps the grabbed point under the pointer.
    // Dragging elsewhere tilts the camera.
    const height = line.near ? Math.min(line.height, camera.position.y - 0.5) : 0;
    dragging = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startAngle: line.near ? angleAt(e.clientX, e.clientY, height, state.lie.x, state.lie.z) : null,
      startAim: state.aim,
      startLaunch: line.near && state.settings ? state.settings.launch : null,
      height,
      lieX: state.lie.x,
      lieZ: state.lie.z,
      cameraDrag: !line.near,
      lastY: e.clientY,
      lastX: e.clientX,
      moved: false,
    };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
    e.preventDefault();
  }

  function move(e: PointerEvent) {
    if (canvas.hasAttribute("data-sky-drag")) return;
    if (!dragging) {
      if (e.pointerType === "mouse") {
        canvas.style.cursor = disabled()
          ? ""
          : exploring?.() ? "grab"
          : nearestLinePoint(e.clientX, e.clientY).near ? "grab" : "ns-resize";
      }
      return;
    }
    if (e.pointerId !== dragging.id) return;
    if (disabled()) {
      end(e);
      return;
    }
    if (dragging.cameraDrag) {
      if (!dragging.moved) {
        if (Math.hypot(e.clientX - dragging.startX, e.clientY - dragging.startY) < 4) return;
        dragging.moved = true;
      }
      onTilt(e.clientY - dragging.lastY, e.clientX - dragging.lastX);
      dragging.lastY = e.clientY;
      dragging.lastX = e.clientX;
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const horizontalFov = 2 * Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) * 180 / Math.PI;
    let delta = ((e.clientX - dragging.startX) / Math.max(1, rect.width)) * horizontalFov * 0.75;
    if (dragging.startAngle !== null && getState().camera === "overview") {
      const y = dragging.startLaunch !== null ? dragging.startY : e.clientY;
      const angle = angleAt(e.clientX, y, dragging.height, dragging.lieX, dragging.lieZ);
      if (angle !== null) {
        delta = ((angle - dragging.startAngle + 540) % 360) - 180;
      }
    }
    const aim = ((dragging.startAim + delta + 180) % 360 + 360) % 360 - 180;
    if (dragging.startLaunch !== null) {
      const launch = Math.round(dragging.startLaunch + (dragging.startY - e.clientY) / 5);
      onAim(
        e.clientX === dragging.startX ? dragging.startAim : Math.round(aim * 10) / 10,
        Math.max(-15, Math.min(45, launch)),
      );
    } else {
      onAim(Math.round(aim * 10) / 10);
    }
  }

  function end(e: PointerEvent) {
    if (!dragging || e.pointerId !== dragging.id) return;
    dragging = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    canvas.style.cursor = "";
  }

  const previousTouch = canvas.style.touchAction;
  canvas.style.touchAction = "none";
  const touchMove = (e: TouchEvent) => {
    if (dragging && e.cancelable) e.preventDefault();
  };
  canvas.addEventListener("touchmove", touchMove, { passive: false });
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("lostpointercapture", end);

  return {
    active: () => dragging !== null,
    aiming: () => dragging !== null && !dragging.cameraDrag,
    dispose() {
      dragging = null;
      canvas.style.touchAction = previousTouch;
      canvas.style.cursor = "";
      canvas.removeEventListener("touchmove", touchMove);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", end);
      canvas.removeEventListener("pointercancel", end);
      canvas.removeEventListener("lostpointercapture", end);
    },
  };
}
