import * as THREE from "three";
import { distance, type Hole, type Tree } from "@/lib/game/holes";
import { BIRD_GUIDE, treeGuide, treeKind, type TreeKind } from "@/lib/game/natureGuide";
import { hasTerrain, terrainHeight } from "@/lib/game/terrain";
import { treeShape } from "@/lib/game/treeCollision";
import type { GameAudio } from "./gameAudio";
import type { SceneState } from "./gameScene";
import { createNatureCard, type NatureTab } from "./natureCard";
import type { Animal, createWildlife } from "./wildlife";

type Subject = { tab: "bird"; animal: Animal } | { tab: "tree"; tree: Tree };
type Options = {
  canvas: HTMLCanvasElement; camera: THREE.PerspectiveCamera; hole: Hole;
  wildlife: ReturnType<typeof createWildlife>; audio: GameAudio; getState: () => SceneState;
  /** True while a throw or another scene has the camera. */
  blocked: () => boolean;
  /** True when a press belongs to the disc, bag, signs, or trajectory line. */
  claimed: (e: PointerEvent) => boolean;
};
const MENUS = "[role=dialog], [data-disc-choices], [data-disc-bag], [data-sign-preview], [data-sandbag-card], [data-game=result]";

/** Lets the player tap a bird or tree to see it up close and read about it. */
export function createNatureFocus({ canvas, camera, hole, wildlife, audio, getState, blocked, claimed }: Options) {
  const parent = canvas.parentElement ?? document.body;
  const raycaster = new THREE.Raycaster();
  const p = new THREE.Vector3(), target = new THREE.Vector3(), offset = new THREE.Vector3(), right = new THREE.Vector3();
  let subject: Subject | null = null;
  let pressed: { x: number; y: number; id: number; menu: boolean } | null = null;
  let mouse: { x: number; y: number } | null = null;
  let turn = 0, pitch = 0, treeYaw = 0;

  const card = createNatureCard(parent, { close, step, tab: openTab, play: (clip) => audio.learn(clip) });
  const tag = document.createElement("div");
  tag.className = "pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full bg-desk/90 px-2.5 py-1 text-xs font-semibold text-neon";
  tag.setAttribute("aria-hidden", "true");
  tag.hidden = true;
  parent.append(tag);

  const birds = () => wildlife.visible() ? wildlife.animals.filter((a) => a.kind === "bird" && a.id && BIRD_GUIDE[a.id] && a.body.visible) : [];
  /** The nearest example of each kind of tree on the hole. */
  function trees() {
    const nearest = new Map<TreeKind, Tree>();
    const lie = getState().lie;
    for (const tree of hole.trees) {
      const kind = treeKind(tree), best = nearest.get(kind);
      if (!best || distance(tree, lie) < distance(best, lie)) nearest.set(kind, tree);
    }
    return nearest;
  }

  function open(next: Subject | null) {
    if (blocked()) return;
    const flock = birds(), kinds = [...trees().keys()];
    const has = { bird: flock.length > 0, tree: kinds.length > 0 };
    subject = next;
    turn = 0;
    pitch = 0;
    tag.hidden = true;
    audio.hush(true);
    if (next?.tab === "bird") {
      const id = next.animal.id!;
      card.show({ tab: "bird", entry: BIRD_GUIDE[id], index: flock.indexOf(next.animal), total: flock.length, has, clip: id });
      audio.learn(id);
    } else if (next) {
      treeYaw = clearSide(next.tree);
      const kind = treeKind(next.tree);
      card.show({ tab: "tree", entry: treeGuide(kind, wildlife.region()), index: kinds.indexOf(kind), total: kinds.length, has });
    } else card.show({ tab: "bird", entry: null, index: 0, total: 0, has });
  }

  function close() {
    if (!card.shown) return;
    subject = null;
    card.hide();
    audio.hush(false);
  }

  function openTab(tab: NatureTab) {
    const animal = birds()[0], tree = [...trees().values()][0];
    if (tab === "bird" && animal) open({ tab, animal });
    else if (tree) open({ tab: "tree", tree });
    else open(null);
  }

  function step(by: number) {
    if (subject?.tab === "bird") {
      const flock = birds();
      if (flock.length) open({ tab: "bird", animal: flock[(flock.indexOf(subject.animal) + by + flock.length) % flock.length] });
    } else if (subject) {
      const all = trees(), kinds = [...all.keys()];
      open({ tab: "tree", tree: all.get(kinds[(kinds.indexOf(treeKind(subject.tree)) + by + kinds.length) % kinds.length])! });
    }
  }

  /** Picks the side of a tree with the fewest other trees in the way, starting from the player's side. */
  function clearSide(tree: Tree) {
    const lie = getState().lie, from = Math.atan2(lie.x - tree.x, lie.z - tree.z);
    const reach = treeFit(tree).far;
    let best = from, least = Infinity;
    for (const turned of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
      const sin = Math.sin(from + turned), cos = Math.cos(from + turned);
      let cost = Math.abs(turned) * 0.3;
      for (const other of hole.trees) {
        if (other === tree) continue;
        const dx = other.x - tree.x, dz = other.z - tree.z, along = dx * sin + dz * cos;
        if (along > 0 && along < reach + 1 && Math.abs(dx * cos - dz * sin) < treeShape(other.scale, other.pine, other).canopyR + 0.5) cost += 1 + along / reach;
      }
      if (cost < least) { least = cost; best = from + turned; }
    }
    return best;
  }

  /** Share of the view left open by the card, and the distance that fits a subject into it. */
  function room() {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight), size = card.size();
    const wide = window.innerWidth >= 640;
    const x = wide ? Math.max(0.3, 1 - (size.width + 24) / w) : 1, y = wide ? 1 : Math.max(0.3, 1 - (size.height + 8) / h);
    return { x, y, tan: Math.tan(camera.fov * Math.PI / 360) / camera.zoom };
  }
  function fit(halfWidth: number, halfHeight: number) {
    const r = room();
    return Math.max(halfWidth / (r.tan * camera.aspect * r.x), halfHeight / (r.tan * r.y));
  }
  function treeFit(tree: Tree) {
    const shape = treeShape(tree.scale, tree.pine, tree), top = shape.canopyY + shape.canopyH;
    return { top, far: fit(shape.canopyR * 1.15, top * 0.58) + shape.canopyR * 0.6 };
  }

  function rayAt(x: number, y: number) {
    const rect = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    raycaster.setFromCamera(new THREE.Vector2((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2), camera);
    return raycaster.ray;
  }

  /** Nearest tree under a screen point, using the same trunk and canopy shapes as disc collisions. */
  function treeAt(x: number, y: number) {
    const { origin: o, direction: d } = rayAt(x, y);
    let found: { tree: Tree; far: number } | null = null;
    for (const tree of hole.trees) {
      const s = treeShape(tree.scale, tree.pine, tree), base = terrainHeight(hole, tree);
      const ox = o.x - tree.x, oz = o.z + tree.z;
      const hit = (rx: number, ry: number, cy: number) => {
        const a = (d.x * d.x + d.z * d.z) / (rx * rx) + d.y * d.y / (ry * ry), oy = o.y - cy;
        const b = (ox * d.x + oz * d.z) / (rx * rx) + oy * d.y / (ry * ry);
        const c = (ox * ox + oz * oz) / (rx * rx) + oy * oy / (ry * ry) - 1;
        const root = b * b - a * c;
        // A canopy around the camera is faded out, so it can't be picked.
        return root < 0 || c < 0 ? Infinity : (-b - Math.sqrt(root)) / a;
      };
      const far = [hit(s.canopyR, s.canopyH, base + s.canopyY), hit(Math.max(0.3, s.trunk), s.canopyY / 2, base + s.canopyY / 2)]
        .reduce((best, t) => t > 0 && t < best ? t : best, Infinity);
      if (far < (found?.far ?? 150)) found = { tree, far };
    }
    if (found && hasTerrain(hole)) {
      for (let t = 2; t < found.far - 1; t += 2) if (o.y + d.y * t < terrainHeight(hole, { x: o.x + d.x * t, z: -(o.z + d.z * t) })) return null;
    }
    return found;
  }

  function project(at: THREE.Vector3) {
    p.copy(at).project(camera);
    return { x: (p.x + 1) / 2 * canvas.clientWidth, y: (1 - p.y) / 2 * canvas.clientHeight, ahead: p.z < 1 };
  }

  /** Small, moving birds get a generous target. */
  function birdAt(x: number, y: number, slack: number) {
    const rect = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    let found: Animal | null = null, best = Infinity;
    for (const animal of birds()) {
      const at = project(animal.body.position), far = animal.body.position.distanceTo(camera.position);
      const reach = Math.max(slack, animal.span! * 0.4 / far / Math.tan(camera.fov * Math.PI / 360) * camera.zoom * canvas.clientHeight / 2);
      const off = Math.hypot(at.x - (x - rect.left), at.y - (y - rect.top));
      if (!at.ahead || off > reach || off >= best) continue;
      if ((treeAt(rect.left + at.x, rect.top + at.y)?.far ?? Infinity) < far - 1) continue;
      found = animal;
      best = off;
    }
    return found;
  }

  function down(e: PointerEvent) {
    pressed = null;
    if (e.target !== canvas || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0) || blocked()) return;
    if (!card.shown && claimed(e)) return;
    const menu = !card.shown && [...parent.querySelectorAll<HTMLElement>(MENUS)].some((n) => !n.hidden);
    pressed = { x: e.clientX, y: e.clientY, id: e.pointerId, menu };
  }
  function up(e: PointerEvent) {
    const start = pressed;
    pressed = null;
    if (!start || e.pointerId !== start.id || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return;
    if (canvas.hasAttribute("data-dog-hit")) { canvas.removeAttribute("data-dog-hit"); return; }
    const animal = birdAt(e.clientX, e.clientY, e.pointerType === "touch" ? 34 : 22);
    // A tap that dismisses an open menu shouldn't also open the tree behind it.
    const tree = animal || start.menu ? null : treeAt(e.clientX, e.clientY)?.tree;
    const next: Subject | null = animal ? { tab: "bird", animal } : tree ? { tab: "tree", tree } : null;
    // Wait until the drag handler has released the pointer.
    if (next) window.setTimeout(() => open(next), 0);
  }
  function cancel() { pressed = null; }
  function move(e: PointerEvent) {
    mouse = e.pointerType !== "touch" && e.target === canvas && !e.buttons ? { x: e.clientX, y: e.clientY } : null;
    if (mouse && !tag.hidden) canvas.style.cursor = "pointer";
  }
  function leave() { mouse = null; }
  function key(e: KeyboardEvent) {
    if (!card.shown || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") step(e.key === "ArrowLeft" ? -1 : 1);
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  const openGuide = () => openTab("bird");

  window.addEventListener("pointerdown", down, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", cancel, true);
  window.addEventListener("keydown", key, true);
  parent.addEventListener("pointermove", move);
  parent.addEventListener("pointerleave", leave);
  parent.addEventListener("smdg:nature-guide", openGuide);
  parent.addEventListener("smdg:open-game-popup", close);

  function hover() {
    const animal = mouse && !card.shown && !blocked() ? birdAt(mouse.x, mouse.y, 22) : null;
    tag.hidden = !animal;
    if (!animal) return;
    const at = project(animal.body.position);
    tag.textContent = BIRD_GUIDE[animal.id!].name;
    tag.style.left = `${canvas.offsetLeft + at.x}px`;
    tag.style.top = `${canvas.offsetTop + at.y - 14}px`;
  }

  return {
    active: () => subject !== null,
    close,
    drag(dx: number, dy: number) {
      if (!subject) return false;
      turn -= dx * 0.008;
      pitch = THREE.MathUtils.clamp(pitch + dy * 0.006, -0.7, 1);
      return true;
    },
    /** The bird to keep clear of leaves. Trees keep their own leaves. */
    clear() {
      return subject?.tab === "bird" ? { x: target.x, y: target.y, z: -target.z } : null;
    },
    camera(desired: THREE.Vector3, look: THREE.Vector3) {
      hover();
      if (card.shown && (blocked() || (subject?.tab === "bird" && !wildlife.visible()))) close();
      if (!subject) return;
      let far: number, yaw: number, tilt: number;
      if (subject.tab === "bird") {
        const { animal } = subject;
        // Aim slightly ahead, because the camera trails what it follows.
        const at = wildlife.predict(animal, 1 / 7), next = wildlife.predict(animal, 0.4);
        target.set(at.x, at.y, -at.z);
        far = fit(animal.span! * 0.62, animal.span! * 0.45);
        // View from inside its circle, a little ahead, where the ground is usually open.
        yaw = Math.atan2(animal.home!.x - at.x + (next.x - at.x) * 9, animal.home!.z - at.z + (next.z - at.z) * 9);
        tilt = 0.3;
      } else {
        const { tree } = subject, size = treeFit(tree);
        target.set(tree.x, terrainHeight(hole, tree) + size.top * 0.5, -tree.z);
        far = size.far;
        yaw = treeYaw;
        tilt = Math.atan2(2 - size.top * 0.5, far);
      }
      yaw += turn;
      tilt = THREE.MathUtils.clamp(tilt + pitch, -1.2, 1.3);
      offset.set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), -Math.cos(yaw) * Math.cos(tilt)).multiplyScalar(far);
      desired.copy(target).add(offset);
      desired.y = Math.max(desired.y, terrainHeight(hole, { x: desired.x, z: -desired.z }) + 0.6);
      look.copy(target);
      // Slide the view so the subject sits in the part the card leaves open.
      const r = room();
      right.set(-Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar((1 - r.x) * r.tan * camera.aspect * far);
      const lower = (1 - r.y) * r.tan * far;
      for (const v of [desired, look]) { v.add(right); v.y -= lower; }
      const floor = terrainHeight(hole, { x: desired.x, z: -desired.z }) + 0.4;
      if (desired.y < floor) { look.y += floor - desired.y; desired.y = floor; }
    },
    dispose() {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", cancel, true);
      window.removeEventListener("keydown", key, true);
      parent.removeEventListener("pointermove", move);
      parent.removeEventListener("pointerleave", leave);
      parent.removeEventListener("smdg:nature-guide", openGuide);
      parent.removeEventListener("smdg:open-game-popup", close);
      tag.remove();
      card.dispose();
    },
  };
}
