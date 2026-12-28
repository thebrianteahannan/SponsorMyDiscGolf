import type * as THREE from "three";
import { FT, basketOf, distance, teeOf, type Hole } from "@/lib/game/holes";
import { CONDITIONS_LABEL, holeConditions } from "@/lib/game/sandbag";
import type { ThrowHandler } from "@/lib/game/shortGame";
import type { SandbagControl } from "@/components/avatar/sandbagAnimation";
import { drawSandbag } from "@/components/avatar/sandbagModel";
import type { SceneState } from "./gameScene";

export function attachSandbag({ scene, hole, canvas, getState, disabled }: {
  scene: THREE.Scene;
  hole: Hole;
  canvas: HTMLCanvasElement;
  getState: () => SceneState;
  disabled: () => boolean;
}) {
  const parent = canvas.parentElement ?? document.body;
  const bag = scene.getObjectByName("disc-bag");
  const control = () => bag?.userData.sandbag as SandbagControl | undefined;
  let conditions = holeConditions(hole);
  let hint = CONDITIONS_LABEL[conditions];
  let handler: ThrowHandler | null = null;
  let reopen = false;
  let wasActive = false;
  let sponsor: string | null = null;
  let shownKey = "";

  const icon = (size: string) => {
    const c = document.createElement("canvas");
    c.className = `${size} shrink-0 rounded-md`;
    c.setAttribute("aria-hidden", "true");
    return c;
  };

  const prompt = document.createElement("button");
  prompt.type = "button";
  prompt.setAttribute("data-sandbag", "");
  prompt.className = "flex w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#c9a66b] bg-desk/90 py-1 pl-1.5 pr-3 text-xs font-semibold text-[#e6c58c] shadow-lg hover:bg-[#c9a66b] hover:text-desk focus-visible:outline-2 focus-visible:outline-neon";
  prompt.hidden = true;
  const promptIcon = icon("h-4 w-6");
  const promptLabel = document.createElement("span");
  prompt.append(promptIcon, promptLabel);

  const dirt = document.createElement("button");
  dirt.type = "button";
  dirt.setAttribute("data-dirt", "");
  dirt.className = "flex w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#a0703f] bg-desk/90 py-1 pl-1.5 pr-3 text-xs font-semibold text-[#d9a874] shadow-lg hover:bg-[#a0703f] hover:text-desk focus-visible:outline-2 focus-visible:outline-neon";
  dirt.hidden = true;
  const dirtIcon = document.createElement("span");
  dirtIcon.className = "h-5 w-5 shrink-0 rounded-md bg-[#6b4426]";
  dirtIcon.setAttribute("aria-hidden", "true");
  const dirtLabel = document.createElement("span");
  dirt.append(dirtIcon, dirtLabel);

  const grip = document.createElement("div");
  grip.setAttribute("data-grip", "");
  grip.className = "absolute z-20 -translate-x-1/2";
  grip.hidden = true;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.setAttribute("aria-haspopup", "true");
  toggle.setAttribute("aria-expanded", "false");
  toggle.className = "flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#c9a66b] bg-desk/90 py-1 pl-1.5 pr-3 text-xs font-semibold text-[#e6c58c] shadow-lg hover:bg-[#c9a66b] hover:text-desk focus-visible:outline-2 focus-visible:outline-neon";
  const toggleIcon = icon("h-4 w-6");
  const toggleLabel = document.createElement("span");
  toggle.append(toggleIcon, toggleLabel);
  const options = document.createElement("div");
  options.setAttribute("role", "group");
  options.setAttribute("aria-label", "Adjust grip options");
  options.className = "absolute flex flex-col gap-1.5 py-1.5";
  options.hidden = true;
  options.append(dirt, prompt);
  grip.append(toggle, options);
  parent.appendChild(grip);
  let pinned = false;
  const setOpen = (open: boolean) => {
    options.hidden = !open;
    if (!open) pinned = false;
    toggle.setAttribute("aria-expanded", String(open));
  };
  const enter = (e: PointerEvent) => { if (e.pointerType === "mouse") setOpen(true); };
  const leave = (e: PointerEvent) => { if (e.pointerType === "mouse" && !pinned) setOpen(false); };
  const clickToggle = () => {
    if (pinned) setOpen(false);
    else { setOpen(true); pinned = true; }
  };
  const outside = (e: PointerEvent) => { if (!options.hidden && !grip.contains(e.target as Node)) setOpen(false); };
  const escape = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || options.hidden) return;
    e.stopPropagation();
    setOpen(false);
    toggle.focus();
  };
  grip.addEventListener("pointerenter", enter);
  grip.addEventListener("pointerleave", leave);
  grip.addEventListener("keydown", escape);
  toggle.addEventListener("click", clickToggle);
  document.addEventListener("pointerdown", outside, true);

  const item = document.createElement("button");
  item.type = "button";
  item.setAttribute("data-sandbag-item", "");
  item.className = "mt-2 flex w-full cursor-pointer items-center gap-2 rounded-lg border border-[#c9a66b]/70 px-2 py-1.5 text-left text-xs text-ink hover:border-[#e6c58c] focus-visible:outline-2 focus-visible:outline-neon";
  const itemIcon = icon("h-7 w-11");
  const itemText = document.createElement("span");
  const itemTitle = document.createElement("span");
  itemTitle.className = "block font-semibold";
  const itemDetail = document.createElement("span");
  itemDetail.className = "block text-[11px] text-muted";
  itemText.append(itemTitle, itemDetail);
  item.append(itemIcon, itemText);
  parent.querySelector("[data-disc-bag-panel]")?.appendChild(item);

  const card = document.createElement("div");
  card.setAttribute("data-sandbag-card", "");
  card.setAttribute("role", "status");
  card.className = "pointer-events-none absolute z-20 flex max-w-[calc(100%-16px)] -translate-x-1/2 -translate-y-full items-center gap-3 rounded-xl border border-[#c9a66b] bg-desk/95 p-2 pr-4 text-ink shadow-lg";
  card.hidden = true;
  const cardIcon = icon("h-12 w-[75px]");
  const cardText = document.createElement("div");
  const cardTitle = document.createElement("p");
  cardTitle.className = "text-sm font-bold";
  const cardSponsor = document.createElement("p");
  cardSponsor.className = "text-sm font-semibold text-[#e6c58c]";
  const cardDetail = document.createElement("p");
  cardDetail.className = "text-xs text-muted";
  cardText.append(cardTitle, cardSponsor, cardDetail);
  card.append(cardIcon, cardText);
  parent.appendChild(card);

  function available() {
    const guide = handler?.guide;
    if (!guide || !control() || disabled()) return false;
    if (parent.hasAttribute("data-exploring") || parent.closest("[data-exploring]")) return false;
    const state = getState();
    if (state.camera === "overview" || distance(guide.lie, basketOf(hole)) < 0.05) return false;
    return distance(guide.lie, teeOf(hole)) < 0.1 || guide.remaining > 5 * FT + 0.0001;
  }

  const onTee = () => Boolean(handler?.guide && distance(handler.guide.lie, teeOf(hole)) < 0.1);

  function grab(returnToMenu: boolean, useDirt = false) {
    const guide = handler?.guide;
    if (!guide || !available() || control()?.active() || (useDirt && !onTee())) return;
    setOpen(false);
    reopen = returnToMenu;
    parent.dispatchEvent(new CustomEvent("smdg:open-game-popup"));
    guide.change({ sandbag: true, dirt: useDirt });
    control()?.start(useDirt);
  }

  const fromPrompt = () => grab(false);
  const fromBag = () => grab(true);
  const fromMenu = (e: Event) => grab(true, (e as CustomEvent<boolean>).detail === true);
  const fromDirt = () => grab(false, true);
  dirt.addEventListener("click", fromDirt);
  prompt.addEventListener("click", fromPrompt);
  item.addEventListener("click", fromBag);
  parent.addEventListener("smdg:use-sandbag", fromMenu);

  return {
    active: () => Boolean(control()?.active()),
    onThrow(next: ThrowHandler | null) {
      handler = next;
    },
    render() {
      const state = getState();
      const next = state.avatar?.sandbagSponsor ?? "";
      if (next !== sponsor) {
        sponsor = next;
        for (const c of [toggleIcon, promptIcon, itemIcon, cardIcon]) drawSandbag(c, next);
      }
      const used = Boolean(handler?.guide?.settings.sandbag);
      const usedDirt = used && Boolean(handler?.guide?.settings.dirt);
      const usedBag = used && !usedDirt;
      const dirtMode = Boolean(control()?.dirt());
      conditions = holeConditions(hole);
      hint = CONDITIONS_LABEL[conditions];
      const key = `${used}|${usedDirt}|${dirtMode}|${sponsor}|${conditions}`;
      if (key !== shownKey) {
        shownKey = key;
        toggleLabel.textContent = used ? "Grip ready ✓" : conditions === "mild" ? "Adjust grip" : `Adjust grip · ${conditions} out`;
        toggle.title = hint;
        promptLabel.textContent = usedBag ? "Sand bag used ✓" : "Use sand bag";
        prompt.title = sponsor ? `${sponsor} sand bag · ${hint}` : hint;
        prompt.setAttribute("aria-label", usedBag ? "Use sand bag again" : "Use sand bag");
        dirtLabel.textContent = usedDirt ? "Dirt used ✓" : "Rub hands in dirt";
        dirt.title = `Rub your hand in the mulch by the tee pad · ${hint}`;
        itemTitle.textContent = usedBag ? "Sand bag used ✓" : "Use sand bag";
        itemDetail.textContent = sponsor ? `Sponsored by ${sponsor} · ${hint}` : hint;
        cardIcon.hidden = dirtMode;
        cardSponsor.textContent = sponsor ? `Sponsored by ${sponsor}` : "";
        cardSponsor.hidden = !sponsor || dirtMode;
        cardDetail.textContent = conditions === "mild" ? "Better grip for this throw" : `${hint}. Grip restored for this throw.`;
      }

      const active = Boolean(control()?.active());
      if (wasActive && !active && reopen) {
        reopen = false;
        window.setTimeout(() => parent.dispatchEvent(new CustomEvent(handler?.discSettings?.needsDisc && (handler.guide?.remaining ?? 0) > 10 ? "smdg:open-disc-bag" : "smdg:show-throw-menu")), 350);
      }
      wasActive = active;
      item.hidden = !available();

      card.hidden = !active;
      if (active) {
        const t = control()!.elapsed();
        const title = dirtMode ? (t < 2.4 ? "Rubbing your hand in the dirt" : "Hands ready") : t < 1.2 ? "Grabbing your sand bag" : t < 2.1 ? "Your sand bag" : t < 4.35 ? "Tossing it for grip" : "Hands ready";
        if (cardTitle.textContent !== title) cardTitle.textContent = title;
        card.style.left = `${canvas.offsetLeft + canvas.clientWidth / 2}px`;
        const narrow = canvas.clientWidth < 900;
        card.style.width = narrow ? `${Math.min(320, canvas.clientWidth - 16)}px` : "";
        card.style.top = `${canvas.offsetTop + canvas.clientHeight - (narrow ? 100 : 12)}px`;
      }

      const pick = parent.querySelector<HTMLElement>("[data-pick-disc]");
      grip.hidden = active || !available() || !pick || pick.hidden;
      prompt.hidden = false;
      dirt.hidden = !onTee();
      if (grip.hidden || !pick) { if (!options.hidden) setOpen(false); return; }
      const half = toggle.offsetWidth / 2;
      const height = toggle.offsetHeight;
      const x = parseFloat(pick.style.left) - canvas.offsetLeft;
      const y = parseFloat(pick.style.top) - canvas.offsetTop;
      let px: number, py: number;
      if (canvas.clientWidth < 700) {
        // Keep the grip option on the left, clear of the player and the bottom controls.
        px = 8 + half;
        py = canvas.clientHeight - 140;
      } else {
        const below = y + 6 + height <= canvas.clientHeight - 60;
        const beside = x - pick.offsetWidth / 2 - half - 6;
        const side = Number(pick.dataset.side ?? 0);
        px = x + side * (half - pick.offsetWidth / 2);
        py = y + 6;
        if (!below) {
          if (beside - half >= 4) { px = beside; py = y - height; }
          else py = y - pick.offsetHeight - height - 6;
        }
        px = Math.max(half + 4, Math.min(canvas.clientWidth - half - 4, px));
      }
      grip.style.left = `${canvas.offsetLeft + px}px`;
      grip.style.top = `${canvas.offsetTop + py}px`;
      if (options.hidden) return;
      const left = px - half;
      const room = canvas.clientWidth - 4 - (px + half);
      const down = py + height + options.offsetHeight <= canvas.clientHeight - 60;
      const sideways = !down && canvas.clientWidth >= 700 && room >= options.offsetWidth + (options.style.padding ? 0 : 6);
      options.style.padding = sideways ? "0 0 0 6px" : "";
      options.style.top = down ? "100%" : "";
      options.style.bottom = down ? "" : sideways ? "0" : "100%";
      options.style.left = sideways ? "100%" : `${Math.min(0, canvas.clientWidth - 4 - (left + options.offsetWidth))}px`;
    },
    dispose() {
      dirt.removeEventListener("click", fromDirt);
      document.removeEventListener("pointerdown", outside, true);
      grip.remove();
      prompt.removeEventListener("click", fromPrompt);
      item.removeEventListener("click", fromBag);
      parent.removeEventListener("smdg:use-sandbag", fromMenu);
      item.remove();
      card.remove();
    },
  };
}
