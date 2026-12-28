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
  const conditions = holeConditions(hole);
  const hint = CONDITIONS_LABEL[conditions];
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
  prompt.className = "absolute z-20 flex -translate-x-1/2 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#c9a66b] bg-desk/90 py-1 pl-1.5 pr-3 text-xs font-semibold text-[#e6c58c] shadow-lg hover:bg-[#c9a66b] hover:text-desk focus-visible:outline-2 focus-visible:outline-neon";
  prompt.hidden = true;
  const promptIcon = icon("h-5 w-5");
  const promptLabel = document.createElement("span");
  prompt.append(promptIcon, promptLabel);
  parent.appendChild(prompt);

  const item = document.createElement("button");
  item.type = "button";
  item.setAttribute("data-sandbag-item", "");
  item.className = "mt-2 flex w-full cursor-pointer items-center gap-2 rounded-lg border border-[#c9a66b]/70 px-2 py-1.5 text-left text-xs text-ink hover:border-[#e6c58c] focus-visible:outline-2 focus-visible:outline-neon";
  const itemIcon = icon("h-9 w-9");
  const itemText = document.createElement("span");
  const itemTitle = document.createElement("span");
  itemTitle.className = "block font-semibold";
  const itemDetail = document.createElement("span");
  itemDetail.className = "block text-[11px] text-muted";
  itemText.append(itemTitle, itemDetail);
  item.append(itemIcon, itemText);
  parent.querySelector("[data-disc-bag]")?.appendChild(item);

  const card = document.createElement("div");
  card.setAttribute("data-sandbag-card", "");
  card.setAttribute("role", "status");
  card.className = "pointer-events-none absolute z-20 flex max-w-[calc(100%-16px)] -translate-x-1/2 -translate-y-full items-center gap-3 rounded-xl border border-[#c9a66b] bg-desk/95 p-2 pr-4 text-ink shadow-lg";
  card.hidden = true;
  const cardIcon = icon("h-16 w-16");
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

  function grab(returnToMenu: boolean) {
    const guide = handler?.guide;
    if (!guide || !available() || control()?.active()) return;
    reopen = returnToMenu;
    parent.dispatchEvent(new CustomEvent("smdg:open-game-popup"));
    guide.change({ sandbag: true });
    control()?.start();
  }

  const fromPrompt = () => grab(false);
  const fromBag = () => grab(true);
  const fromMenu = () => grab(true);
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
        for (const c of [promptIcon, itemIcon, cardIcon]) drawSandbag(c, next);
      }
      const used = Boolean(handler?.guide?.settings.sandbag);
      const key = `${used}|${sponsor}`;
      if (key !== shownKey) {
        shownKey = key;
        promptLabel.textContent = used ? "Grip ready ✓" : conditions === "mild" ? "Sand bag" : `Sand bag · ${conditions} out`;
        prompt.title = sponsor ? `${sponsor} sand bag · ${hint}` : hint;
        prompt.setAttribute("aria-label", used ? "Use sand bag again" : "Use sand bag");
        itemTitle.textContent = used ? "Sand bag used ✓" : "Use sand bag";
        itemDetail.textContent = sponsor ? `Sponsored by ${sponsor} · ${hint}` : hint;
        cardSponsor.textContent = sponsor ? `Sponsored by ${sponsor}` : "";
        cardSponsor.hidden = !sponsor;
        cardDetail.textContent = conditions === "mild" ? "Better grip for this throw" : `${hint}. Grip restored for this throw.`;
      }

      const active = Boolean(control()?.active());
      if (wasActive && !active && reopen) {
        reopen = false;
        window.setTimeout(() => parent.dispatchEvent(new CustomEvent("smdg:show-throw-menu")), 350);
      }
      wasActive = active;
      item.hidden = !available();

      card.hidden = !active;
      if (active) {
        const t = control()!.elapsed();
        const title = t < 1.2 ? "Grabbing your sand bag" : t < 2.1 ? "Your sand bag" : t < 4.35 ? "Tossing it for grip" : "Hands ready";
        if (cardTitle.textContent !== title) cardTitle.textContent = title;
        card.style.left = `${canvas.offsetLeft + canvas.clientWidth / 2}px`;
        const narrow = canvas.clientWidth < 900;
        card.style.width = narrow ? `${Math.min(320, canvas.clientWidth - 16)}px` : "";
        card.style.top = `${canvas.offsetTop + canvas.clientHeight - (narrow ? 100 : 12)}px`;
      }

      const pick = parent.querySelector<HTMLElement>("[data-pick-disc]");
      prompt.hidden = active || !available() || !pick || pick.hidden;
      if (prompt.hidden || !pick) return;
      const half = prompt.offsetWidth / 2;
      const x = parseFloat(pick.style.left) - canvas.offsetLeft;
      const y = parseFloat(pick.style.top) - canvas.offsetTop;
      const below = y + 6 + prompt.offsetHeight <= canvas.clientHeight - 100;
      const beside = x - pick.offsetWidth / 2 - half - 6;
      let px = x, py = y + 6;
      if (!below) {
        if (beside - half >= 4) { px = beside; py = y - prompt.offsetHeight; }
        else py = y - pick.offsetHeight - prompt.offsetHeight - 6;
      }
      prompt.style.left = `${canvas.offsetLeft + Math.max(half + 4, Math.min(canvas.clientWidth - half - 4, px))}px`;
      prompt.style.top = `${canvas.offsetTop + py}px`;
    },
    dispose() {
      prompt.removeEventListener("click", fromPrompt);
      item.removeEventListener("click", fromBag);
      parent.removeEventListener("smdg:use-sandbag", fromMenu);
      prompt.remove();
      item.remove();
      card.remove();
    },
  };
}
