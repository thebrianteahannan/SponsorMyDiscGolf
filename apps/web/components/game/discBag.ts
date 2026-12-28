import * as THREE from "three";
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
import { BAG, createDiscBagModel } from "./discBagModel";
import { createBagPicker } from "./bagPicker";

type Options = {
  scene: THREE.Object3D;
  hole: Hole;
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  disc: THREE.Object3D;
  disabled: () => boolean;
  dragging: () => boolean;
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = "") => {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  if (node instanceof HTMLButtonElement) node.type = "button";
  return node;
};
const chip = "cursor-pointer rounded-lg border px-2 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-neon";

export function attachDiscBag({ scene, hole, canvas, camera, disc, disabled, dragging }: Options) {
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
  const model = createDiscBagModel(bag, true);
  const picker = createBagPicker({ scene, bag, discs: model.discs, camera, hole, held: disc });

  const teeSigns = createTeeSigns(scene, hole);
  let flagPlayer: PlayerSkill | undefined;

  const menu = el("div", "absolute z-30 overflow-hidden text-ink");
  menu.setAttribute("role", "group");
  menu.setAttribute("aria-label", "Your disc bag");
  menu.setAttribute("data-disc-bag", "");
  menu.hidden = true;
  menu.style.background = "radial-gradient(ellipse at 45% 45%, rgba(5,10,8,0) 45%, rgba(5,10,8,0.45) 100%)";
  menu.style.touchAction = "none";
  parent.appendChild(menu);

  const layer = el("div", "pointer-events-none absolute inset-0");
  const head = el("div", "pointer-events-none absolute left-3 top-3 flex items-center gap-2");
  const title = el("p", "rounded-full bg-desk/85 px-3 py-1.5 font-display text-lg leading-none", "Pull a disc from your bag");
  const close = el("button", "pointer-events-auto absolute right-3 top-3 cursor-pointer rounded-full border border-line bg-desk/90 px-3 py-1.5 text-sm font-semibold hover:border-neon focus-visible:outline-2 focus-visible:outline-neon", "✕");
  close.setAttribute("aria-label", "Close disc bag");
  const dismiss = () => {
    const back = returnToThrow && !handler?.discSettings?.needsDisc;
    hide();
    if (back) window.setTimeout(() => { if (!visible && !unavailable()) parent.dispatchEvent(new CustomEvent("smdg:show-throw-menu")); }, 450);
  };
  close.addEventListener("click", dismiss);
  head.append(title);

  const panel = el("div", "absolute overflow-y-auto rounded-xl border border-line bg-desk/95 p-2.5 shadow-lg");
  panel.setAttribute("data-disc-bag-panel", "");
  const info = el("div", "mb-2 flex items-start gap-2");
  info.setAttribute("aria-live", "polite");
  const swatch = el("span", "mt-0.5 h-8 w-8 shrink-0 rounded-full border-2 border-white/30 shadow-inner");
  const infoText = el("div", "min-w-0 flex-1");
  const infoName = el("p", "text-sm font-bold");
  const infoFlight = el("p", "text-xs text-muted");
  const infoBadge = el("p", "text-[11px] font-semibold text-neon");
  infoText.append(infoName, infoFlight, infoBadge);
  info.append(swatch, infoText);
  const take = el("button", `${chip} mb-2 w-full border-neon bg-neon text-desk hover:brightness-110`, "Take this disc");
  take.addEventListener("click", () => pullDisc(focus));
  const stabilityRow = el("div", "mb-2 grid grid-cols-3 gap-1");
  const extras = el("div", "grid grid-cols-2 gap-1");
  const reason = el("details", "mt-1 px-1 text-xs text-muted");
  const reasonSummary = el("summary", "cursor-pointer py-1", "Why this disc?");
  const reasonText = el("p", "pb-1 leading-relaxed text-ink");
  reason.append(reasonSummary, reasonText);
  panel.append(info, take, stabilityRow, extras, reason);
  menu.append(layer, head, close, panel);

  let handler: ThrowHandler | null = null;
  let visible = false;
  let timer = 0;
  let lastKey = "";
  let focus = 0;
  let touchStart: { x: number; y: number } | null = null;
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
    returnToThrow = false;
    picker.close();
    panel.hidden = layer.hidden = head.hidden = close.hidden = false;
  }

  function choose(patch: { discId?: string; stability?: Stability }) {
    if (unavailable()) return;
    handler?.selectDisc?.(patch);
    if (patch.discId && (handler?.guide || returnToThrow)) {
      hide();
      window.setTimeout(() => { if (!visible && !unavailable()) parent.dispatchEvent(new CustomEvent("smdg:show-throw-menu")); }, 450);
      return;
    }
    if (patch.discId) hide();
  }

  function pullDisc(i: number, stability?: Stability) {
    if (unavailable() || !picker.pick.browsing || !DISCS[i]) return;
    const back = returnToThrow;
    panel.hidden = layer.hidden = head.hidden = close.hidden = true;
    picker.pull(i, () => {
      returnToThrow = back;
      panel.hidden = layer.hidden = head.hidden = close.hidden = false;
      if (unavailable()) { hide(); return; }
      choose({ discId: DISCS[i].id, ...(stability ? { stability } : {}) });
    });
  }

  const stabilities = (["understable", "stock", "overstable"] as Stability[]).map((stability) => {
    const button = el("button", "", stability);
    button.addEventListener("click", () => choose({ stability }));
    stabilityRow.appendChild(button);
    return { button, stability };
  });

  const guided = (label: string) => {
    hide();
    parent.querySelector("[data-disc-choices]")?.dispatchEvent(new CustomEvent("smdg:guided-action", { detail: label }));
  };
  const useRecommended = el("button", `${chip} col-span-2 border-neon bg-neon/15 text-neon hover:bg-neon hover:text-desk`, "★ Take recommended disc");
  useRecommended.addEventListener("click", () => {
    const r = recommendation();
    if (r) pullDisc(DISCS.findIndex((d) => d.id === r.discId), r.stability);
  });
  const quick = el("button", `${chip} col-span-2 border-line text-ink hover:border-neon hover:text-neon`, "Quick throw");
  quick.title = "Use all recommended settings and release";
  quick.addEventListener("click", () => guided(quick.dataset.label ?? "Quick throw"));
  const longPutts = (["Jump putt", "Step putt"] as const).map((label) => {
    const b = el("button", `${chip} border-line text-ink hover:border-neon hover:text-neon`, label);
    b.addEventListener("click", () => guided(label));
    return b;
  });
  extras.append(useRecommended, quick, ...longPutts);

  let press: { i: number; y: number; id: number; was: boolean; touch: boolean } | null = null;
  const setFocus = (i: number) => {
    if (focus === i) return;
    focus = i;
    picker.setFocus(i);
    lastKey = "";
  };
  const choices = DISCS.map((d, i) => {
    const button = el("button", "pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full focus-visible:outline-2 focus-visible:outline-neon");
    button.setAttribute("data-bag-disc", d.id);
    button.style.touchAction = "none";
    const tag = el("span", "pointer-events-none absolute left-1/2 top-full mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-full bg-desk/80 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-ink");
    button.append(tag);
    button.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && !press) setFocus(i); });
    button.addEventListener("focus", () => setFocus(i));
    button.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      press = { i, y: e.clientY, id: e.pointerId, was: focus === i, touch: e.pointerType !== "mouse" };
      button.setPointerCapture(e.pointerId);
      setFocus(i);
    });
    button.addEventListener("pointermove", (e) => {
      if (press?.id !== e.pointerId) return;
      picker.setDrag(i, THREE.MathUtils.clamp((press.y - e.clientY) / 80, 0, 1));
    });
    button.addEventListener("pointerup", (e) => {
      if (press?.id !== e.pointerId) return;
      const p = press;
      press = null;
      picker.setDrag(-1, 0);
      const lifted = p.y - e.clientY;
      if (lifted > 40 || (Math.abs(lifted) < 12 && (!p.touch || p.was))) pullDisc(i);
    });
    button.addEventListener("pointercancel", () => { press = null; picker.setDrag(-1, 0); });
    button.addEventListener("click", (e) => { if (e.detail === 0) pullDisc(i); });
    layer.appendChild(button);
    return { button, tag };
  });

  function project(point: THREE.Vector3) {
    const rect = canvas.getBoundingClientRect();
    const p = point.clone().project(camera);
    return { x: (p.x + 1) / 2 * rect.width, y: (1 - p.y) / 2 * rect.height, visible: p.z >= -1 && p.z <= 1 };
  }

  function bounds() {
    camera.updateMatrixWorld();
    bag.updateMatrixWorld(true);
    const corners: ReturnType<typeof project>[] = [];
    for (const x of [-BAG.halfWidth, BAG.halfWidth]) for (const y of [0, BAG.height]) for (const z of [BAG.back, BAG.front]) corners.push(project(bag.localToWorld(new THREE.Vector3(x, y, z))));
    return { left: Math.min(...corners.map((p) => p.x)), right: Math.max(...corners.map((p) => p.x)), top: Math.min(...corners.map((p) => p.y)), bottom: Math.max(...corners.map((p) => p.y)), visible: corners.every((p) => p.visible) };
  }

  function overBag(e: PointerEvent) {
    if (e.target !== canvas || unavailable() || !bag.visible) return false;
    const rect = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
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

  function refresh() {
    const current = handler?.discSettings;
    const stability = current?.stability ?? "stock";
    const skill = handler?.skill;
    const throwStyle = handler?.style ?? "backhand";
    const suggestion = recommendation();
    const guide = handler?.guide;
    const key = `${focus}|${getDistanceUnit()}|${current?.needsDisc}|${current?.discId}|${stability}|${skill?.id}|${skill?.name}|${skill?.maxDrive}|${throwStyle}|${suggestion?.discId}|${suggestion?.stability}`;
    if (key === lastKey) return;
    lastKey = key;
    model.setStability(stability);
    const style = (active: boolean) => `${chip} ${active ? "border-neon bg-neon/15 text-neon" : "border-line text-ink hover:bg-neon hover:text-desk"}`;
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
    const recIndex = suggestion ? DISCS.findIndex((d) => d.id === suggestion.discId) : -1;
    picker.setRecommended(recIndex);
    choices.forEach(({ button, tag }, i) => {
      const d = DISCS[i];
      const flight = flightLabel(flightFor(d, stability));
      tag.textContent = `${i === recIndex ? "★ " : ""}${d.type} ${flightFor(d, stability).speed}`;
      tag.classList.toggle("text-neon", i === recIndex);
      button.setAttribute("aria-label", `${d.type} ${flight}${distances ? `, about ${formatFeet(distances[d.id])}` : ""}${i === recIndex ? ", recommended" : ""}`);
      button.setAttribute("aria-pressed", String(!current?.needsDisc && d.id === current?.discId));
    });
    const d = DISCS[focus];
    swatch.style.background = `radial-gradient(circle at 35% 30%, #fff8, ${d.color} 45%, ${d.color})`;
    infoName.textContent = `${d.type} · ${stability[0].toUpperCase()}${stability.slice(1)}`;
    infoFlight.textContent = `${flightLabel(flightFor(d, stability))}${distances ? ` · About ${formatFeet(distances[d.id])}` : ""}`;
    infoBadge.hidden = focus !== recIndex;
    if (suggestion && focus === recIndex) infoBadge.textContent = suggestion.stability === stability ? "★ Recommended" : `★ Recommended: ${suggestion.stability[0].toUpperCase()}${suggestion.stability.slice(1)}`;
    take.textContent = `Take ${d.type.toLowerCase()}`;
    const fresh = Boolean(guide && current?.needsDisc);
    extras.hidden = reason.hidden = !suggestion;
    if (suggestion) reasonText.textContent = suggestion.reason();
    quick.hidden = !fresh;
    quick.dataset.label = quick.textContent = (guide?.remaining ?? 99) <= 10 ? "Quick putt" : "Quick throw";
    for (const b of longPutts) b.hidden = !(fresh && guide && guide.remaining > 10 && guide.remaining <= 60 && handler?.select);
  }

  function layout() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    menu.style.left = `${canvas.offsetLeft}px`;
    menu.style.top = `${canvas.offsetTop}px`;
    menu.style.width = `${w}px`;
    menu.style.height = `${h}px`;
    const side = w >= 700 && w > h;
    // Stay below the full screen score bar.
    const top = (parent.querySelector<HTMLElement>('[data-game="camera"]')?.offsetTop ?? 12) - canvas.offsetTop;
    head.style.top = close.style.top = `${top}px`;
    const below = top + 46;
    for (const b of [useRecommended, quick]) b.style.gridColumn = side || quick.hidden ? "" : "span 1";
    if (side) {
      const pw = 260;
      Object.assign(panel.style, { width: `${pw}px`, left: `${w - pw - 12}px`, right: "", bottom: "", top: `${below}px`, maxHeight: `${h - below - 12}px` });
      picker.setArea({ x: 0.02, y: below / h, w: (w - pw - 24) / w - 0.02, h: (h - below - 16) / h }, 5);
    } else {
      const pw = Math.min(w - 16, 420);
      Object.assign(panel.style, { width: `${pw}px`, left: `${(w - pw) / 2}px`, right: "", top: "", bottom: "8px", maxHeight: `${Math.round(h * 0.36)}px` });
      const ph = panel.offsetHeight + 16;
      const free = Math.max(120, h - ph - below);
      picker.setArea({ x: 0.03, y: below / h, w: 0.94, h: free / h }, w / free > 1.1 ? 5 : w / free > 0.7 ? 4 : 3);
    }
  }

  function render() {
    teeSigns.update(flagPlayer);
    if (!visible) { picker.update(); return; }
    if (unavailable()) { hide(); return; }
    menu.hidden = false;
    if (!picker.pulling()) {
      refresh();
      layout();
    }
    picker.update();
    if (!picker.pick.browsing) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    choices.forEach(({ button, tag }, i) => {
      const s = picker.screen(i, w, h);
      button.style.left = `${s.x}px`;
      button.style.top = `${s.y}px`;
      button.style.width = button.style.height = `${Math.max(28, s.r * 2)}px`;
      button.style.zIndex = i === focus ? "2" : "1";
      tag.hidden = s.r < 22;
    });
  }

  function show() {
    window.clearTimeout(timer);
    if (visible) return;
    visible = true;
    const current = handler?.discSettings;
    const start = current?.needsDisc ? recommendation()?.discId ?? current.discId : current?.discId;
    focus = Math.max(0, DISCS.findIndex((d) => d.id === start));
    title.textContent = current?.needsDisc ? "Pull a disc from your bag" : "Swap your disc";
    lastKey = "";
    bag.visible = true;
    picker.open(focus);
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
    if (visible && !picker.pulling()) hide();
  }

  function up(e: PointerEvent) {
    if (!touchStart) return;
    const moved = Math.hypot(e.clientX - touchStart.x, e.clientY - touchStart.y);
    touchStart = null;
    if (moved < 8 && overBag(e)) {
      e.stopImmediatePropagation();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { if (!unavailable()) show(); }, 10);
    }
  }

  function open(e: Event) {
    if (unavailable() || !(e.target instanceof Element)) return;
    returnToThrow = Boolean(e.target.closest("[data-disc-choices]"));
    show();
  }

  function outside(e: PointerEvent) {
    if (visible && !picker.pulling() && !parent.contains(e.target as Node)) hide();
  }

  function key(e: KeyboardEvent) {
    if (!visible) return;
    if (e.key === "Escape") { e.stopImmediatePropagation(); dismiss(); return; }
    if (!picker.pick.browsing || panel.contains(e.target as Node)) return;
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step) { e.preventDefault(); choices[(focus + step + DISCS.length) % DISCS.length].button.focus(); }
  }

  parent.addEventListener("smdg:open-disc-bag", open);
  parent.addEventListener("smdg:show-throw-menu", hide);
  parent.addEventListener("smdg:open-game-popup", hide);
  document.addEventListener("pointerdown", outside);
  window.addEventListener("keydown", key, true);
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
      picker.dispose();
      model.dispose();
      teeSigns.dispose();
      parent.removeEventListener("pointerdown", down, true);
      parent.removeEventListener("pointerup", up, true);
      parent.removeEventListener("smdg:open-disc-bag", open);
      parent.removeEventListener("smdg:show-throw-menu", hide);
      parent.removeEventListener("smdg:open-game-popup", hide);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", key, true);
      menu.remove();
    },
  };
}
