import type { Simulation } from "@/lib/game/physics";

const DURATION = 3.6;

export function createMisfireEffect(canvas: HTMLCanvasElement) {
  const banner = document.createElement("div");
  banner.setAttribute("role", "status");
  banner.setAttribute("data-misfire", "");
  banner.hidden = true;
  banner.style.cssText = "position:absolute;left:50%;top:18%;transform:translateX(-50%);z-index:24;pointer-events:none;text-align:center;width:max-content;max-width:calc(100% - 24px);box-sizing:border-box;padding:10px 24px;border-radius:16px;background:rgba(30,14,12,.88);border:1px solid rgba(255,140,61,.9);box-shadow:0 8px 30px rgba(0,0,0,.3);";

  const title = document.createElement("div");
  title.style.cssText = "font-size:clamp(30px,5vw,56px);font-weight:900;letter-spacing:.04em;line-height:1.1;color:#ff8c3d;";
  title.textContent = "MISFIRE!";
  const reason = document.createElement("div");
  reason.style.cssText = "font-size:14px;font-weight:600;color:#fff;margin-top:3px;";
  const stats = document.createElement("div");
  stats.style.cssText = "font-size:13px;font-weight:500;color:#ffe0c7;margin-top:4px;";
  banner.append(title, reason, stats);
  canvas.parentElement?.appendChild(banner);

  let shown: Simulation | null = null;
  let active = false;
  let elapsed = 0;

  function start(sim: Simulation) {
    if (!sim.misfire || shown === sim) return;
    shown = sim;
    active = true;
    elapsed = 0;
    const { rating, chance } = sim.misfire;
    const percent = chance * 100;
    const value = percent < 1 ? percent.toFixed(1) : String(Math.round(percent));
    reason.textContent = `Oops! Your player made a mistake. ${sim.misfire.reason}`;
    stats.textContent = `At a rating of ${rating}, you misfire about ${value}% of the time on throws like this.`;
    banner.hidden = false;
    render();
  }

  function render() {
    const pop = Math.min(1, elapsed / 0.25);
    const wobble = Math.sin(elapsed * 14) * Math.max(0, 1 - elapsed / 1.4);
    banner.style.transform = `translateX(-50%) scale(${0.6 + 0.4 * pop + Math.sin(pop * Math.PI) * 0.12}) rotate(${wobble * 3}deg)`;
    title.style.transform = `translateX(${wobble * 8}px) rotate(${-wobble * 5}deg)`;
    banner.style.opacity = String(Math.min(1, Math.max(0, (DURATION - elapsed) / 0.4)));
  }

  return {
    update(delta: number, animation: { sim: Simulation; elapsed: number } | null, tombstone: boolean) {
      if (animation?.sim.misfire && animation.elapsed > 0.15) start(animation.sim);
      if (!active) return;
      elapsed += delta;
      if (elapsed >= DURATION || tombstone) {
        active = false;
        banner.hidden = true;
        return;
      }
      render();
    },
    finish(sim: Simulation) {
      if (!sim.tombstone) start(sim);
    },
    reset() {
      active = false;
      shown = null;
      banner.hidden = true;
    },
    dispose() {
      banner.remove();
    },
  };
}
