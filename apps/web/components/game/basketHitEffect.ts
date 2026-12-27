import * as THREE from "three";
import type { Simulation } from "@/lib/game/physics";
import type { BasketHit, BasketPart } from "@/lib/game/closePuttMiss";

const EFFECTS: Record<BasketPart, { text: string; fill: string; inner: string; color: string }> = {
  band: { text: "CLANK!", fill: "#ffcf33", inner: "#fff3a6", color: "#e63924" },
  basket: { text: "DOINK!", fill: "#ff8a3d", inner: "#ffe08a", color: "#c91f36" },
  chains: { text: "BOINK!", fill: "#4cc9f0", inner: "#d9f7ff", color: "#6c35d9" },
  pole: { text: "TING!", fill: "#ff5c8a", inner: "#ffe0eb", color: "#ffffff" },
};

const DURATION = 1.3;

export function createBasketHitEffect(canvas: HTMLCanvasElement) {
  const overlay = document.createElement("div");
  overlay.hidden = true;
  overlay.setAttribute("role", "status");
  overlay.setAttribute("data-basket-hit", "");
  overlay.style.cssText = "position:absolute;left:0;top:0;width:190px;height:120px;pointer-events:none;z-index:25;";
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 190 120");
  svg.style.cssText = "width:100%;height:100%;overflow:visible;";

  const burst = (scale: number) => Array.from({ length: 28 }, (_, i) => {
    const a = i / 28 * Math.PI * 2;
    const r = (i % 2 === 0 ? (i % 4 === 0 ? 1 : 0.86) : 0.57) * scale;
    return `${(95 + Math.cos(a) * 89 * r).toFixed(1)},${(60 + Math.sin(a) * 54 * r).toFixed(1)}`;
  }).join(" ");

  const outer = document.createElementNS(ns, "polygon");
  outer.setAttribute("points", burst(1));
  outer.setAttribute("stroke", "#111");
  outer.setAttribute("stroke-width", "4");
  outer.setAttribute("stroke-linejoin", "miter");
  const inner = document.createElementNS(ns, "polygon");
  inner.setAttribute("points", burst(0.72));
  const label = document.createElementNS(ns, "text");
  label.setAttribute("x", "95");
  label.setAttribute("y", "73");
  label.setAttribute("text-anchor", "middle");
  label.setAttribute("font-size", "39");
  label.setAttribute("font-weight", "900");
  label.setAttribute("font-style", "italic");
  label.setAttribute("font-family", "Impact, 'Arial Black', sans-serif");
  label.setAttribute("stroke", "#111");
  label.setAttribute("stroke-width", "3");
  label.setAttribute("paint-order", "stroke");
  label.setAttribute("stroke-linejoin", "round");
  svg.append(outer, inner, label);
  overlay.appendChild(svg);
  canvas.parentElement?.appendChild(overlay);

  let hit: BasketHit | null = null;
  let elapsed = 0;
  let shown: Simulation | null = null;
  const point = new THREE.Vector3();

  function start(sim: Simulation) {
    if (!sim.basketHit || shown === sim) return;
    shown = sim;
    hit = sim.basketHit;
    elapsed = 0;
    const effect = EFFECTS[hit.part];
    outer.setAttribute("fill", effect.fill);
    inner.setAttribute("fill", effect.inner);
    label.setAttribute("fill", effect.color);
    label.textContent = effect.text;
    label.setAttribute("textLength", effect.text.length > 5 ? "132" : "100");
    label.setAttribute("lengthAdjust", "spacingAndGlyphs");
    overlay.setAttribute("data-basket-hit", hit.part);
    overlay.hidden = false;
  }

  return {
    update(delta: number, camera: THREE.Camera, animation: { sim: Simulation; elapsed: number } | null) {
      if (animation?.sim.basketHit) {
        const h = animation.sim.basketHit;
        if (shown !== animation.sim && animation.elapsed >= h.frame * animation.sim.dt) {
          start(animation.sim);
          delta = 0;
        }
      }
      if (!hit) return;
      elapsed += delta;
      if (elapsed >= DURATION) {
        hit = null;
        overlay.hidden = true;
        return;
      }
      point.set(hit.x, hit.y, -hit.z).project(camera);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const size = width < 500 ? 0.72 : 1;
      const halfW = 95 * size;
      const halfH = 60 * size;
      const x = Math.max(halfW + 4, Math.min(width - halfW - 4, (point.x + 1) / 2 * width));
      const y = Math.max(halfH + 4, Math.min(height - halfH - 4, (1 - point.y) / 2 * height - 45 * size));
      let scale: number;
      if (elapsed < 0.12) scale = 0.25 + 1.05 * (elapsed / 0.12);
      else if (elapsed < 0.25) scale = 1.3 - 0.3 * ((elapsed - 0.12) / 0.13);
      else scale = 1 + Math.sin(elapsed * 28) * 0.025;
      const fade = Math.min(1, (DURATION - elapsed) / 0.25);
      overlay.style.opacity = String(fade);
      overlay.style.transform = `translate(${canvas.offsetLeft + x - 95}px, ${canvas.offsetTop + y - 60}px) rotate(-8deg) scale(${size * scale})`;
      overlay.style.visibility = point.z > 1 ? "hidden" : "visible";
    },
    start,
    dispose() {
      overlay.remove();
    },
  };
}
