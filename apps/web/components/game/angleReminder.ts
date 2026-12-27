import type { ThrowGuide } from "@/lib/game/lineUp";

export function renderAngleReminder(root: HTMLElement, guide: ThrowGuide, unavailable: () => boolean, done: () => void, back: () => void) {
  const s = guide.settings;
  const addText = (content: string, className: string) => {
    const p = document.createElement("p");
    p.className = `col-span-6 ${className}`;
    p.textContent = content;
    root.appendChild(p);
  };
  const addButton = (label: string, action: () => void, disabled = false, primary = false) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.disabled = disabled;
    b.className = `${primary ? "col-span-6 mt-1 border-neon bg-neon text-desk hover:brightness-110" : "col-span-3 border-line text-ink hover:border-neon hover:text-neon"} cursor-pointer rounded-lg border px-2 py-1.5 text-xs font-semibold disabled:cursor-default disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-neon`;
    b.addEventListener("click", () => {
      if (!unavailable()) action();
    });
    root.appendChild(b);
  };
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

  addText("Adjust the hyzer and nose angle if needed before throwing.", "mb-1 text-xs text-muted");
  addText(
    `Hyzer / Anhyzer: ${s.hyzer === 0 ? "Flat" : s.hyzer < 0 ? `Hyzer ${-s.hyzer}°` : `Anhyzer ${s.hyzer}°`}`,
    "mt-1 text-xs font-semibold text-neon",
  );
  addButton("Hyzer +5°", () => guide.change({ hyzer: clamp(s.hyzer - 5, -45, 45) }), s.hyzer <= -45);
  addButton("Anhyzer +5°", () => guide.change({ hyzer: clamp(s.hyzer + 5, -45, 45) }), s.hyzer >= 45);
  addText(
    `Nose angle: ${s.nose === 0 ? "Level" : s.nose < 0 ? `Down ${-s.nose}°` : `Up ${s.nose}°`}`,
    "mt-1 text-xs font-semibold text-neon",
  );
  addButton("Nose down 1°", () => guide.change({ nose: clamp(s.nose - 1, -10, 15) }), s.nose <= -10);
  addButton("Nose up 1°", () => guide.change({ nose: clamp(s.nose + 1, -10, 15) }), s.nose >= 15);
  addText("You can also drag the disc or the arrows around it.", "mt-1 text-[11px] text-muted");
  addButton("Back", back);
  addButton("Done", done, false, true);
  const [backButton, doneButton] = Array.from(root.children).slice(-2) as HTMLElement[];
  backButton.classList.add("mt-1");
  doneButton.classList.replace("col-span-6", "col-span-3");
}

export function positionAngleReminder(menu: HTMLElement, canvas: HTMLCanvasElement, x: number, y: number) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const w = menu.offsetWidth;
  const h = menu.offsetHeight;
  const right = x + 110;
  const left = x - 110 - w;
  let cx = x;
  let bottom = y - 10;
  if (right + w <= width - 4) {
    cx = right + w / 2;
    bottom = Math.min(height - 60, y + h / 2);
  } else if (y + 50 + h <= height - 4) {
    bottom = y + 50 + h;
  } else if (left >= 4) {
    cx = left + w / 2;
  } else {
    cx = width / 2;
    bottom = y - 40;
  }
  cx = Math.max(w / 2 + 4, Math.min(width - w / 2 - 4, cx));
  bottom = Math.max(h + 4, Math.min(height - 4, bottom));
  return { x: cx, y: bottom };
}
