const CONTROLS = "[data-game-message], [data-game=\"skills\"], [data-game=\"menu-links\"], [data-signup-reminder]";

/** Canvas y that floating controls should stay above so they clear the status label and bottom buttons. */
export function throwUiFloor(canvas: HTMLCanvasElement) {
  const area = canvas.getBoundingClientRect();
  let floor = canvas.clientHeight - 4;
  for (const el of document.querySelectorAll<HTMLElement>(CONTROLS)) {
    const style = getComputedStyle(el);
    if (el.hidden || style.visibility === "hidden" || style.display === "none") continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) continue;
    if (rect.bottom <= area.top || rect.top >= area.bottom) continue;
    floor = Math.min(floor, rect.top - area.top - 6);
  }
  return Math.max(64, floor);
}
