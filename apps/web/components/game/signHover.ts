import * as THREE from "three";
import { trackAds } from "@/lib/game/adsClient";
import { throwUiFloor } from "./throwUiFloor";

export type SignInfo = {
  material: THREE.MeshBasicMaterial;
  label: string;
  url?: string;
  adId?: string;
  sponsor?: boolean;
};

export function sponsorUrl(website: string) {
  if (!website) return undefined;
  try {
    const url = new URL(website);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

type Options = {
  scene: THREE.Scene;
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  dragging: () => boolean;
  blocked: (e: PointerEvent) => boolean;
};

export function attachSignHover({ scene, canvas, camera, dragging, blocked }: Options) {
  const parent = canvas.parentElement ?? document.body;
  const overlay = document.createElement("div");
  overlay.setAttribute("data-sign-preview", "");
  overlay.className = "absolute z-[34] rounded-lg bg-desk/95 p-1.5 shadow-2xl";
  overlay.hidden = true;

  const link = document.createElement("a");
  link.className = "block text-center text-ink no-underline";
  const image = document.createElement("canvas");
  image.className = "block h-auto w-full";
  image.setAttribute("role", "img");
  const caption = document.createElement("div");
  caption.className = "pt-1.5 text-xs font-semibold text-neon";
  link.append(image, caption);

  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "✕";
  close.setAttribute("aria-label", "Close sign preview");
  close.className = "absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border border-line bg-desk text-sm text-ink";
  const arrow = document.createElement("div");
  arrow.setAttribute("aria-hidden", "true");
  arrow.className = "pointer-events-none absolute h-3 w-3 bg-desk";
  const highlight = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  highlight.setAttribute("aria-hidden", "true");
  highlight.setAttribute("class", "pointer-events-none absolute z-[33] overflow-hidden");
  const outline = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
  outline.setAttribute("fill", "none");
  outline.setAttribute("stroke", "#39ff6a");
  outline.setAttribute("stroke-width", "3");
  outline.setAttribute("stroke-linejoin", "round");
  highlight.append(outline);
  highlight.style.display = "none";
  overlay.append(link, arrow, close);
  parent.append(highlight, overlay);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let active: SignInfo | null = null;
  let activeHolder: THREE.Object3D | null = null;
  let shownMap: THREE.Texture | null = null;
  let shownUrl: string | undefined;
  let touch = false;
  let timer = 0;
  let pressed: { x: number; y: number; sign: SignInfo | null; holder: THREE.Object3D | null; moved: boolean } | null = null;

  function visible(object: THREE.Object3D | null) {
    let root = object;
    while (object) {
      if (!object.visible) return false;
      root = object;
      object = object.parent;
    }
    return root === scene;
  }

  function pick(e: { clientX: number; clientY: number }) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    raycaster.setFromCamera(pointer, camera);
    const faces: THREE.Object3D[] = [];
    scene.traverse((object) => {
      if (object.userData.sign && visible(object)) {
        for (const child of object.children) {
            if (child instanceof THREE.Mesh && !Array.isArray(child.material) && child.material instanceof THREE.MeshBasicMaterial && child.material.map) faces.push(child);
        }
      }
    });
    const hit = raycaster.intersectObjects(faces, false)[0];
    if (!hit?.object.parent) return null;

    // Avoid showing signs hidden behind trees.
    const trees: THREE.Object3D[] = [];
    scene.traverse((object) => {
      if (object instanceof THREE.InstancedMesh) trees.push(object);
    });
    const treeHit = raycaster.intersectObjects(trees, false)[0];
    if (treeHit && treeHit.distance < hit.distance - 0.1) return null;

    const holder = hit.object.parent;
    return { holder, sign: holder.userData.sign as SignInfo };
  }

  function hide() {
    window.clearTimeout(timer);
    active = null;
    activeHolder = null;
    shownMap = null;
    shownUrl = undefined;
    overlay.hidden = true;
    highlight.style.display = "none";
  }

  function refresh() {
    if (!active) return;
    const map = active.material.map;
    const source = map?.image as HTMLCanvasElement | undefined;
    if (!source) return;
    if (map !== shownMap) {
      shownMap = map;
      image.width = source.width;
      image.height = source.height;
      image.getContext("2d")?.drawImage(source, 0, 0);
      image.setAttribute("aria-label", active.label);
    }
    if (active.url !== shownUrl || link.dataset.ready !== "1") {
      shownUrl = active.url;
      link.dataset.ready = "1";
      if (active.url) {
        link.href = active.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer sponsored";
        link.setAttribute("aria-label", `${active.label} (opens in a new tab)`);
        caption.textContent = touch ? "Tap to visit sponsor ↗" : "Click to visit sponsor ↗";
        caption.hidden = false;
      } else {
        link.removeAttribute("href");
        link.removeAttribute("target");
        link.removeAttribute("aria-label");
        caption.hidden = true;
      }
    }
  }

  function show(found: { holder: THREE.Object3D; sign: SignInfo }, e: { clientX: number; clientY: number }, isTouch = false) {
    window.clearTimeout(timer);
    if (active === found.sign && !overlay.hidden) return;
    active = found.sign;
    activeHolder = found.holder;
    shownMap = null;
    link.dataset.ready = "";
    touch = isTouch;
    close.hidden = !isTouch && !found.sign.sponsor;
    refresh();

    const width = canvas.clientWidth, height = canvas.clientHeight;
    const aspect = image.width / Math.max(1, image.height);
    const extra = (active.url ? 32 : 12);
    let w = Math.min(aspect < 1 ? 240 : aspect > 3 ? 380 : 300, width - 32);
    let h = w / aspect;
    const bottomSpace = Math.max(8, height - throwUiFloor(canvas));
    const maxH = Math.max(100, Math.min(340, height * 0.5, height - 60 - bottomSpace) - extra);
    if (h > maxH) {
      h = maxH;
      w = h * aspect;
    }
    overlay.style.width = `${w + 12}px`;
    overlay.hidden = false;

    const rect = canvas.getBoundingClientRect();
    const box = new THREE.Box3();
    for (const child of found.holder.children) {
      if (child instanceof THREE.Mesh && !Array.isArray(child.material) && child.material instanceof THREE.MeshBasicMaterial && child.material.map) {
        box.expandByObject(child);
      }
    }
    let signLeft = Infinity, signRight = -Infinity, signTop = Infinity, signBottom = -Infinity;
    for (const bx of [box.min.x, box.max.x]) {
      for (const by of [box.min.y, box.max.y]) {
        for (const bz of [box.min.z, box.max.z]) {
          const p = new THREE.Vector3(bx, by, bz).project(camera);
          const px = (p.x + 1) / 2 * width, py = (1 - p.y) / 2 * height;
          signLeft = Math.min(signLeft, px);
          signRight = Math.max(signRight, px);
          signTop = Math.min(signTop, py);
          signBottom = Math.max(signBottom, py);
        }
      }
    }
    const x = Number.isFinite(signLeft) ? (signLeft + signRight) / 2 : e.clientX - rect.left;
    const ow = overlay.offsetWidth, oh = overlay.offsetHeight;
    const minTop = Math.min(60, Math.max(8, height - oh - 8));
    let left = Math.max(8, Math.min(width - ow - 8, x - ow / 2));
    const placeAbove = signTop - oh - 8 >= minTop;
    let top = placeAbove ? signTop - oh - 8 : signBottom + 8;
    top = Math.max(minTop, Math.min(height - oh - bottomSpace, top));

    const toggle = canvas.closest("[data-game=scene]")?.parentElement?.parentElement
      ?.querySelector<HTMLElement>('button[aria-label="Show controls"]');
    if (toggle) {
      const t = toggle.getBoundingClientRect();
      const tl = t.left - rect.left, tt = t.top - rect.top, tb = t.bottom - rect.top;
      if (t.width && left + ow > tl && top < tb && top + oh > tt) {
        if (tl - ow - 8 >= 8) {
          left = tl - ow - 8;
        } else {
          const available = Math.max(100, tl - 16);
          overlay.style.width = `${available}px`;
          left = 8;
          top = placeAbove ? signTop - overlay.offsetHeight - 8 : signBottom + 8;
          top = Math.max(minTop, Math.min(height - overlay.offsetHeight - bottomSpace, top));
        }
      }
    }

    const face = found.holder.children.find((child) =>
      child instanceof THREE.Mesh && !Array.isArray(child.material) && child.material instanceof THREE.MeshBasicMaterial && child.material.map
    ) as THREE.Mesh | undefined;
    if (face) {
      face.geometry.computeBoundingBox();
      const b = face.geometry.boundingBox!;
      const points = [[b.min.x, b.min.y], [b.max.x, b.min.y], [b.max.x, b.max.y], [b.min.x, b.max.y]].map(([fx, fy]) => {
        const p = new THREE.Vector3(fx, fy, 0).applyMatrix4(face.matrixWorld).project(camera);
        return `${(p.x + 1) / 2 * width},${(1 - p.y) / 2 * height}`;
      });
      outline.setAttribute("points", points.join(" "));
      highlight.style.left = `${canvas.offsetLeft}px`;
      highlight.style.top = `${canvas.offsetTop}px`;
      highlight.style.width = `${width}px`;
      highlight.style.height = `${height}px`;
      highlight.style.display = "";
    }
    arrow.hidden = x < left || x > left + overlay.offsetWidth;
    arrow.style.left = `${Math.max(12, Math.min(overlay.offsetWidth - 12, x - left)) - 6}px`;
    arrow.style.top = placeAbove ? `${overlay.offsetHeight - 6}px` : "-6px";
    arrow.style.transform = placeAbove ? "rotate(45deg)" : "rotate(225deg)";
    overlay.style.left = `${canvas.offsetLeft + left}px`;
    overlay.style.top = `${canvas.offsetTop + top}px`;
  }

  function move(e: PointerEvent) {
    if (e.pointerType === "touch") return;
    if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 8) {
      pressed.moved = true;
      hide();
      return;
    }
    if (dragging() || pressed?.moved) {
      hide();
      return;
    }
    if (overlay.contains(e.target as Node)) {
      window.clearTimeout(timer);
      return;
    }
    if (touch && active) return;
    if (active?.sponsor) {
      if (e.target === canvas && !blocked(e) && pick(e)?.sign.sponsor) canvas.style.cursor = "zoom-in";
      return;
    }
    if (e.target !== canvas || blocked(e)) {
      hide();
      return;
    }
    const found = pick(e);
    if (found?.sign.sponsor) {
      hide();
      canvas.style.cursor = "zoom-in";
    } else if (found) {
      show(found, e);
      canvas.style.cursor = found.sign.url ? "pointer" : "zoom-in";
    } else if (active) {
      const r = overlay.getBoundingClientRect();
      const near = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 12 && e.clientY <= r.bottom + 12;
      if (!near) hide();
    }
  }

  function down(e: PointerEvent) {
    if (overlay.contains(e.target as Node)) {
      e.stopPropagation();
      return;
    }
    pressed = null;
    if (e.target !== canvas) {
      hide();
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const found = blocked(e) ? null : pick(e);
    if (e.pointerType === "touch") {
      hide();
      if (found) e.stopImmediatePropagation();
    } else if (active?.sponsor && found?.sign !== active) {
      hide();
    }
    pressed = { x: e.clientX, y: e.clientY, sign: found?.sign ?? null, holder: found?.holder ?? null, moved: false };
  }

  function up(e: PointerEvent) {
    if (!pressed) return;
    const start = pressed;
    pressed = null;
    if (!start.sign || !start.holder || start.moved) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return;
    if (e.pointerType === "touch") {
      show({ holder: start.holder, sign: start.sign }, e, true);
    } else if (start.sign.sponsor) {
      if (active === start.sign) hide();
      else show({ holder: start.holder, sign: start.sign }, e);
    }
  }

  function cancel() {
    pressed = null;
  }

  function leave(e: PointerEvent) {
    if (e.pointerType === "touch" || touch || active?.sponsor) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(hide, 150);
  }

  function outside(e: PointerEvent) {
    if (!active) return;
    if (!parent.contains(e.target as Node)) hide();
  }

  function key(e: KeyboardEvent) {
    if (e.key === "Escape") hide();
  }

  link.addEventListener("click", () => {
    if (active?.adId && active.url) trackAds("click", [active.adId]);
  });
  close.addEventListener("click", hide);
  parent.addEventListener("pointermove", move);
  parent.addEventListener("pointerdown", down, true);
  parent.addEventListener("pointerup", up, true);
  parent.addEventListener("pointercancel", cancel);
  parent.addEventListener("pointerleave", leave);
  document.addEventListener("pointerdown", outside);
  window.addEventListener("keydown", key);

  return {
    active: () => active !== null,
    over: (e: PointerEvent) => pick(e) !== null,
    render() {
      if (!active) return;
      if (!visible(activeHolder)) {
        hide();
        return;
      }
      refresh();
    },
    dispose() {
      hide();
      parent.removeEventListener("pointermove", move);
      parent.removeEventListener("pointerdown", down, true);
      parent.removeEventListener("pointerup", up, true);
      parent.removeEventListener("pointercancel", cancel);
      parent.removeEventListener("pointerleave", leave);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", key);
      overlay.remove();
      highlight.remove();
    },
  };
}
