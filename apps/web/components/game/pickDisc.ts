import * as THREE from "three";
import { FT, basketOf, distance, headingTo, teeOf, type Hole, type Point } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";
import type { ThrowHandler } from "@/lib/game/shortGame";
import type { SceneState } from "./gameScene";
import { BAG } from "./discBagModel";
import { hitsSandbag } from "./sandbagControl";
import { throwUiFloor } from "./throwUiFloor";

export function attachPickDisc({ scene, hole, canvas, camera, getState, disabled }: {
  scene: THREE.Scene;
  hole: Hole;
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  getState: () => SceneState;
  disabled: () => boolean;
}) {
  const parent = canvas.parentElement ?? document.body;
  const bag = scene.getObjectByName("disc-bag")!;
  const tee = teeOf(hole);
  const basket = basketOf(hole);
  const teePosition = bag.position.clone();
  const teeRotation = bag.rotation.y;
  let placed: Point = tee;
  let handler: ThrowHandler | null = null;
  let pressed: { x: number; y: number; wasOpen: boolean } | null = null;
  let hovered = false;

  const prompt = document.createElement("button");
  prompt.type = "button";
  prompt.setAttribute("data-pick-disc", "");
  prompt.className = "absolute z-20 -translate-x-1/2 -translate-y-full cursor-pointer whitespace-nowrap rounded-full border border-neon bg-desk/90 px-3 py-1 text-xs font-semibold text-neon shadow-lg hover:bg-neon hover:text-desk focus-visible:outline-2 focus-visible:outline-neon";
  prompt.hidden = true;
  parent.appendChild(prompt);

  const menuOpen = () => {
    const menu = parent.querySelector<HTMLElement>("[data-disc-choices]");
    return Boolean(menu && !menu.hidden);
  };

  function available() {
    const guide = handler?.guide;
    if (!guide || !handler?.discSettings?.needsDisc || disabled()) return false;
    if (parent.hasAttribute("data-exploring") || parent.closest("[data-exploring]")) return false;
    return distance(guide.lie, tee) < 0.1 || guide.remaining > 5 * FT + 0.0001;
  }

  function placeBag(lie: Point) {
    if (distance(lie, placed) < 0.01) return;
    placed = { ...lie };
    if (distance(lie, tee) < 0.1 || distance(lie, basket) < 0.1) {
      bag.position.copy(teePosition);
      bag.rotation.y = teeRotation;
      return;
    }
    const heading = headingTo(lie, basket);
    const rx = Math.cos(heading), rz = -Math.sin(heading);
    const spot = (side: number) => ({ x: lie.x + rx * 1.3 * side, z: lie.z + rz * 1.3 * side });
    const blocked = (p: Point) => hole.trees.some((tree) => distance(tree, p) < 0.6 + 0.4 * tree.scale);
    const right = spot(1), left = spot(-1);
    const p = blocked(right) && !blocked(left) ? left : right;
    bag.position.set(p.x, terrainHeight(hole, p), -p.z);
    bag.rotation.y = -heading;
  }

  function project(point: THREE.Vector3) {
    const p = point.clone().project(camera);
    return { x: (p.x + 1) / 2 * canvas.clientWidth, y: (1 - p.y) / 2 * canvas.clientHeight, visible: p.z >= -1 && p.z <= 1 };
  }

  function over(e: PointerEvent) {
    if (e.target !== canvas || !available()) return false;
    const avatar = scene.getObjectByName("game-avatar");
    if (!avatar) return false;
    camera.updateMatrixWorld();
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const pad = e.pointerType === "touch" ? 12 : 6;
    const points: ReturnType<typeof project>[] = [];
    for (const [origin, height, radius] of [[avatar.position, 1.45, 0.35], [bag.position, BAG.height, BAG.halfWidth]] as const) {
      for (const dx of [-radius, radius]) for (const dz of [-radius, radius]) for (const dy of [0, height]) {
        points.push(project(new THREE.Vector3(origin.x + dx, origin.y + dy, origin.z + dz)));
      }
    }
    if (points.some((p) => !p.visible)) return false;
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    return x >= Math.min(...xs) - pad && x <= Math.max(...xs) + pad && y >= Math.min(...ys) - pad && y <= Math.max(...ys) + pad;
  }

  function open() {
    if (!available()) return;
    parent.dispatchEvent(new CustomEvent("smdg:show-throw-menu"));
  }

  function down(e: PointerEvent) {
    pressed = null;
    if (hitsSandbag(scene, camera, canvas, e)) return;
    if ((e.pointerType === "mouse" && e.button !== 0) || !over(e)) return;
    e.stopImmediatePropagation();
    pressed = { x: e.clientX, y: e.clientY, wasOpen: menuOpen() };
  }

  function up(e: PointerEvent) {
    if (!pressed) return;
    const start = pressed;
    pressed = null;
    e.stopImmediatePropagation();
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) return;
    if (start.wasOpen) parent.dispatchEvent(new CustomEvent("smdg:open-game-popup"));
    else open();
  }

  function cancel() {
    pressed = null;
  }

  function move(e: PointerEvent) {
    hovered = e.pointerType !== "touch" && over(e) && !hitsSandbag(scene, camera, canvas, e);
    if (hovered) canvas.style.cursor = "pointer";
  }

  function leave() {
    hovered = false;
  }

  prompt.addEventListener("click", open);
  window.addEventListener("pointerdown", down, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", cancel, true);
  window.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", leave);

  return {
    over,
    onThrow(next: ThrowHandler | null) {
      handler = next;
    },
    render() {
      const state = getState();
      placeBag(state.lie);
      const overlay = [...parent.querySelectorAll<HTMLElement>("[data-disc-bag], [data-sign-preview], [role=dialog]")]
        .some((el) => !el.hidden);
      if (!available() || menuOpen() || overlay || state.camera === "overview") {
        prompt.hidden = true;
        return;
      }
      const left = handler?.guide?.remaining ?? 0;
      const label = left <= 10 ? "Choose putting style" : left <= 60 ? "Choose putt or throw" : "Choose throw";
      if (prompt.textContent !== label) prompt.textContent = label;
      const anchor = project(bag.position.clone().setY(bag.position.y + 0.45));
      const avatar = scene.getObjectByName("game-avatar");
      if (!anchor.visible || !avatar) {
        prompt.hidden = true;
        return;
      }
      const outward = bag.position.clone().sub(avatar.position).setY(0).normalize();
      const edge = project(bag.position.clone().addScaledVector(outward, BAG.halfWidth + 0.05).setY(bag.position.y + 0.45));
      prompt.hidden = false;
      prompt.style.opacity = hovered ? "1" : "0.92";
      const half = prompt.offsetWidth / 2;
      const direction = edge.x >= anchor.x ? 1 : -1;
      let x = edge.x + direction * (half + 6);
      let y = anchor.y + prompt.offsetHeight / 2;
      prompt.dataset.side = String(direction);
      if (x - half < 4 || x + half > canvas.clientWidth - 4) {
        prompt.dataset.side = "0";
        // Sit below the bag when there is no room beside it.
        const below = project(bag.position.clone().setY(bag.position.y - 0.15));
        x = Math.max(half + 4, Math.min(canvas.clientWidth - half - 4, anchor.x));
        y = below.y + prompt.offsetHeight + 6;
      }
      y = Math.max(prompt.offsetHeight + 4, Math.min(throwUiFloor(canvas), y));
      prompt.style.left = `${canvas.offsetLeft + x}px`;
      prompt.style.top = `${canvas.offsetTop + y}px`;
    },
    dispose() {
      prompt.removeEventListener("click", open);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", cancel, true);
      window.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      prompt.remove();
    },
  };
}
