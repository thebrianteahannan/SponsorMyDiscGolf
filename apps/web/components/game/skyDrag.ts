import * as THREE from "three";
import { glowMode, setGlowMode } from "@/lib/game/glow";

const KEY = "smdg-sky-time";
const REACH = 36;

type Bodies = { sun: THREE.Vector3; moon: THREE.Vector3; sunOn: boolean; moonOn: boolean };

/** Lets the player drag the sun or moon to play at a different time of day. */
export function createSkyDrag({ canvas, moon, daylight }: {
  canvas: HTMLCanvasElement;
  moon: THREE.Object3D;
  daylight: { bodies: () => Bodies; timeAt: (dir: THREE.Vector3, moon: boolean) => number };
}) {
  const parent = canvas.parentElement ?? document.body;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const projected = new THREE.Vector3();
  const world = new THREE.Vector3();
  let camera: THREE.Camera | null = null;
  let drag: { id: number; moon: boolean; x: number; time: number } | null = null;
  const label = document.createElement("div");
  label.hidden = true;
  label.className = "pointer-events-none absolute left-1/2 top-14 z-20 -translate-x-1/2 rounded-lg bg-desk/90 px-3 py-1 text-sm font-semibold text-ink";
  parent.appendChild(label);

  const replay = () => canvas.hasAttribute("data-animal-replay") || canvas.hasAttribute("data-lightning-replay");
  const saved = () => { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch { return 0; } };
  if (!replay() && !canvas.hasAttribute("data-sky-time") && saved()) canvas.setAttribute("data-sky-time", String(saved()));

  function screenOf(dir: THREE.Vector3, cam: THREE.Camera) {
    projected.copy(cam.position).addScaledVector(dir, 400).project(cam);
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + (projected.x * 0.5 + 0.5) * rect.width, y: rect.top + (-projected.y * 0.5 + 0.5) * rect.height, ahead: projected.z < 1 };
  }

  function hit(x: number, y: number) {
    if (!camera || replay()) return null;
    if (glowMode() !== "off") {
      moon.getWorldPosition(world);
      projected.copy(world).project(camera);
      if (projected.z >= 1) return null;
      const rect = canvas.getBoundingClientRect();
      const sx = rect.left + (projected.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-projected.y * 0.5 + 0.5) * rect.height;
      return Math.hypot(sx - x, sy - y) <= REACH ? { moon: true } : null;
    }
    const bodies = daylight.bodies();
    const aim = (dir: THREE.Vector3, on: boolean) => {
      if (!on) return false;
      const at = screenOf(dir, camera!);
      return at.ahead && Math.hypot(at.x - x, at.y - y) <= REACH;
    };
    if (aim(bodies.sun, bodies.sunOn)) return { moon: false };
    if (aim(bodies.moon, bodies.moonOn)) return { moon: true };
    return null;
  }

  function show(time: number) {
    label.hidden = false;
    label.textContent = new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  function setTime(time: number) {
    canvas.setAttribute("data-sky-time", String(Math.round(time)));
    try { sessionStorage.setItem(KEY, String(Math.round(time))); } catch { /* Storage may be unavailable. */ }
    show(time);
  }

  function down(e: PointerEvent) {
    if (e.target !== canvas || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0) || drag) return;
    const found = hit(e.clientX, e.clientY);
    if (!found) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (glowMode() !== "off") setGlowMode("off");
    drag = { id: e.pointerId, moon: found.moon, x: e.clientX, time: Number(canvas.getAttribute("data-sky-time")) || Date.now() };
    canvas.setAttribute("data-sky-drag", "");
    try { canvas.setPointerCapture(e.pointerId); } catch { /* A synthetic pointer may not capture. */ }
    canvas.style.cursor = "grabbing";
    show(drag.time);
  }

  function move(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id || !camera) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    if (drag.moon) setTime(drag.time + (e.clientX - drag.x) * 4 * 60000);
    else setTime(daylight.timeAt(raycaster.ray.direction, false));
  }

  function hover(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    if (drag) canvas.style.cursor = "grabbing";
    else if (e.target === canvas && hit(e.clientX, e.clientY)) canvas.style.cursor = "pointer";
  }

  function up(e: PointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    drag = null;
    canvas.removeAttribute("data-sky-drag");
    label.hidden = true;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    canvas.style.cursor = "";
  }

  window.addEventListener("pointerdown", down, true);
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointermove", hover);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", up, true);

  return {
    frame(next: THREE.Camera) { camera = next; },
    holdMoon(dir: THREE.Vector3 | null) {
      if (drag?.moon && dir) daylight.bodies().moon.copy(dir);
    },
    moonDir() { return drag?.moon && camera ? raycaster.ray.direction : null; },
    dispose() {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointermove", hover);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      canvas.removeAttribute("data-sky-drag");
      label.remove();
    },
  };
}
