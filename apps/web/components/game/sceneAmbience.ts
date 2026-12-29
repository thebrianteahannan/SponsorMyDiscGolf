import type * as THREE from "three";
import type { Hole } from "@/lib/game/holes";
import type { Simulation, Wind } from "@/lib/game/physics";
import { weatherFor } from "@/lib/game/weather";
import type { createGameAvatar } from "@/components/avatar/gameAvatar";
import { createGameAudio } from "./gameAudio";
import { createWildlife } from "./wildlife";
import type { MarshalHud } from "@/lib/game/marshal";
import { glowMode } from "@/lib/game/glow";
import { createCompanions } from "./companions";
import { createPollinators } from "./scenePollinators";

/** Wildlife, sound effects, and the marshal scene for a mounted hole. */
export function createSceneAmbience(scene: THREE.Scene, hole: Hole, canvas: HTMLCanvasElement, shadows: boolean, avatar: ReturnType<typeof createGameAvatar>, camera: THREE.PerspectiveCamera) {
  const wildlife = createWildlife(scene, hole, shadows);
  const audio = createGameAudio(canvas, hole);
  const companions = createCompanions(scene, hole, canvas, camera, shadows, () => avatar.position(), () => avatar.marshal.active() || avatar.sandbag.active());
  const pollinators = createPollinators(scene, hole, canvas, camera, shadows, () => avatar.position());
  const parent = canvas.parentElement;
  let flight: Simulation | null = null;
  let seen = -1;
  let hudKey = "";
  let hits = 0;

  const callMarshal = (e: Event) => {
    if ((e as CustomEvent<boolean>).detail === false) { avatar.marshal.stop(); return; }
    avatar.sandbag.stop();
    avatar.marshal.start();
    hudKey = "";
    hits = 0;
    audio.whistle();
  };
  const callAct = (e: Event) => avatar.marshal.act(String((e as CustomEvent<string>).detail ?? ""));
  parent?.addEventListener("smdg:marshal", callMarshal);
  parent?.addEventListener("smdg:marshal-act", callAct);
  const zap = () => audio.zap();
  parent?.addEventListener("smdg:lightning", zap);
  const bonk = (e: Event) => audio.bonk((e as CustomEvent<string>).detail === "bird");
  parent?.addEventListener("smdg:animal", bonk);
  const animalReplay = canvas.hasAttribute("data-animal-replay");

  return {
    wildlife,
    audio,
    companions,
    update(delta: number, time: number, wind: Wind, animation: { sim: Simulation; elapsed: number } | null) {
      const kind = weatherFor(hole.id)?.kind;
      const stormy = kind === "rain" || kind === "storm" || kind === "snow";
      const night = !animalReplay && ((canvas.getAttribute("data-lightning-replay") ?? glowMode()) !== "off" || canvas.hasAttribute("data-night"));
      const here = avatar.position();
      wildlife.update(delta, time, !animalReplay && (kind === "storm" || night), here ? { x: here.x, z: -here.z } : undefined);
      companions.update(delta, time);
      pollinators.update(delta, time, !animalReplay && (kind === "storm" || night));
      audio.update(delta, Math.hypot(wind.x, wind.z), stormy, night);

      if (animation?.sim.animal) {
        if (flight !== animation.sim && animation.elapsed > 0) { flight = animation.sim; audio.whoosh(); }
      } else if (animation?.sim.lightning) {
        if (animation.sim.lightning.target === "disc" && flight !== animation.sim && animation.elapsed > 0) { flight = animation.sim; audio.whoosh(); }
      } else if (animation) {
        if (flight !== animation.sim) { flight = animation.sim; seen = -1; }
        const { sim } = animation;
        const index = animation.elapsed > 0 ? Math.floor(animation.elapsed / sim.dt) : -1;
        if (index >= 0 && seen < 0) audio.whoosh();
        const crossed = (frame?: number) => frame !== undefined && seen < frame && index >= frame;
        if (crossed(sim.chainHit?.frame)) audio.chains();
        if (sim.basketHit && crossed(sim.basketHit.frame)) {
          if (sim.basketHit.part === "chains") { if (!sim.chainHit) audio.chains(); } else audio.clank();
        }
        if (crossed(sim.frames.length - 1)) {
          if (sim.outcome === "holed" && !sim.chainHit) audio.chains();
          else if (sim.outcome !== "holed") audio.thud();
        }
        seen = Math.max(seen, index);
      } else if (flight?.lightning || flight?.animal) {
        flight = null;
      } else if (flight) {
        if (flight.outcome === "holed" && !flight.chainHit && seen < flight.frames.length - 1) audio.chains();
        else if (flight.outcome !== "holed" && seen < flight.frames.length - 1) audio.thud();
        flight = null;
      }

      if (avatar.marshal.active()) {
        const hud: MarshalHud = avatar.marshal.hud();
        const key = JSON.stringify(hud);
        if (key !== hudKey) { hudKey = key; parent?.dispatchEvent(new CustomEvent("smdg:marshal-hud", { detail: hud })); }
        if (avatar.marshal.hits() !== hits) { hits = avatar.marshal.hits(); audio.bonk(false); }
      } else if (hudKey) {
        hudKey = "";
        hits = 0;
        parent?.dispatchEvent(new CustomEvent("smdg:marshal-hud", { detail: null }));
      }
    },
    dispose() {
      parent?.removeEventListener("smdg:marshal", callMarshal);
      parent?.removeEventListener("smdg:marshal-act", callAct);
      parent?.removeEventListener("smdg:lightning", zap);
      parent?.removeEventListener("smdg:animal", bonk);
      wildlife.dispose();
      companions.dispose();
      pollinators.dispose();
      audio.dispose();
    },
  };
}
