import * as THREE from "three";
import { createGameAvatar } from "@/components/avatar/gameAvatar";
import { basketOf, distance, headingTo, teeOf, type Hole, type Point } from "@/lib/game/holes";
import type { CardState, CardThrow } from "@/lib/game/multiplayer";
import { DISCS, type Frame, type Simulation, type ThrowSettings } from "@/lib/game/physics";
import { terrainHeight } from "@/lib/game/terrain";
import { currentCard, localCard, onCardThrow, reportThrow, type CardPlayer } from "./cardSession";
import { createGameDisc } from "./gameDisc";
import type { SceneState } from "./gameScene";

const RAD = Math.PI / 180;
const WAITING: [number, number][] = [[-2.1, -0.4], [2.9, -0.6], [-3.4, -1.2]];

function nameTag(name: string, color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 512; canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  ctx.font = "bold 44px Arial, sans-serif";
  const w = Math.min(500, ctx.measureText(name).width + 56);
  ctx.fillStyle = "rgba(12,16,24,0.82)";
  ctx.beginPath(); ctx.roundRect((512 - w) / 2, 8, w, 80, 24); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(name, 256, 50, 450);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false, fog: false }));
  sprite.renderOrder = 20;
  return sprite;
}

function createRemote(scene: THREE.Scene, hole: Hole, shadows: boolean, player: CardPlayer) {
  const tee = teeOf(hole), basket = basketOf(hole);
  const discModel = createGameDisc(shadows);
  const disc = discModel.group;
  scene.add(disc);
  const avatar = createGameAvatar(scene, shadows, disc, basket, tee, hole, true);
  const tag = nameTag(player.name, player.color);
  scene.add(tag);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32), new THREE.MeshBasicMaterial({ color: player.color, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
  ring.rotation.x = -Math.PI / 2;
  scene.add(ring);
  const trail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: player.color, transparent: true, opacity: 0.7, depthWrite: false }));
  trail.frustumCulled = false;
  scene.add(trail);

  let source: CardState | null = null;
  let state: SceneState | null = null;
  let flight: { sim: Simulation; elapsed: number } | null = null;
  let trailLeft = 0;
  const queue: CardThrow[] = [];

  const place = (f: Frame) => {
    disc.position.set(f.x, Math.max(terrainHeight(hole, f) + 0.08, f.y), -f.z);
    disc.rotation.set(f.nose, -f.heading, -f.bank, "YXZ");
  };
  const sceneState = (lie: Point, settings: ThrowSettings, celebrate = false): SceneState => ({
    lie, aim: settings.aim, preview: [], settings: { ...settings, needsDisc: false }, avatar: player.avatar,
    color: (DISCS.find((d) => d.id === settings.discId) ?? DISCS[0]).color, camera: "player", wind: { x: 0, z: 0 }, celebrate,
  });
  function idle(next: SceneState) {
    state = next;
    const s = next.settings!;
    discModel.setDisc(s);
    const a = next.aim * RAD;
    disc.position.set(next.lie.x + Math.sin(a) * 0.5, 1.5 + terrainHeight(hole, next.lie), -(next.lie.z + Math.cos(a) * 0.5));
    disc.rotation.set(s.nose * RAD, -a, -s.hyzer * (s.style === "forehand" ? -1 : 1) * RAD, "YXZ");
    ring.position.set(next.lie.x, terrainHeight(hole, next.lie) + 0.06, -next.lie.z);
    ring.visible = distance(next.lie, basket) > 0.05;
  }
  function drawTrail(frames: Frame[]) {
    trail.geometry.dispose();
    trail.geometry = new THREE.BufferGeometry().setFromPoints(frames.map((f) => new THREE.Vector3(f.x, Math.max(terrainHeight(hole, f) + 0.08, f.y), -f.z)));
    trail.visible = frames.length > 1;
  }

  return {
    player,
    camera(desired: THREE.Vector3, look: THREE.Vector3) {
      if (!state) return false;
      const a = state.aim * RAD, fx = Math.sin(a), fz = Math.cos(a);
      const focus = flight && flight.elapsed > 0 ? { x: disc.position.x, z: -disc.position.z } : state.lie;
      const ground = terrainHeight(hole, focus);
      const behind = { x: focus.x - fx * 6, z: focus.z - fz * 6 };
      desired.set(behind.x, Math.max(ground + 3.2, terrainHeight(hole, behind) + 1.5), -behind.z);
      const ahead = { x: focus.x + fx * 5, z: focus.z + fz * 5 };
      look.set(ahead.x, terrainHeight(hole, ahead) + 1.2, -ahead.z);
      return true;
    },
    throw(t: CardThrow) { if (queue.length < 3) queue.push(t); },
    update(card: CardState, slot: number, delta: number, time: number, camera: THREE.Camera) {
      if (!flight && queue.length) {
        const t = queue.shift()!;
        idle(sceneState(t.lie, t.settings));
        avatar.update(state!, false, 0, time);
        flight = { sim: t.sim, elapsed: 0 };
        avatar.playback.start(state!);
        drawTrail([]);
      }
      if (flight) {
        if (avatar.playback.advance(flight, state!, delta, time)) {
          const { frames, dt } = flight.sim;
          const at = flight.elapsed / dt;
          const i = Math.min(Math.floor(at), frames.length - 1);
          if (i >= frames.length - 1 && !avatar.playback.holdFinish()) {
            drawTrail(avatar.playback.trail(frames, frames.length - 1, dt, true));
            avatar.playback.finish();
            place(frames[frames.length - 1]);
            flight = null; source = null; trailLeft = 3;
          } else {
            const a = frames[i], b = frames[Math.min(i + 1, frames.length - 1)], k = Math.min(1, at - i);
            const f = { ...a, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
            avatar.playback.place(place, f, frames[0]);
            discModel.spin(delta, 0.6);
            if (i % 3 === 0) drawTrail(avatar.playback.trail(frames, i, dt));
          }
        }
      } else {
        if (source !== card) {
          source = card;
          let lie = card.lie;
          if (!card.finished && distance(lie, tee) < 0.1) {
            const h = headingTo(tee, hole.path[1]), [side, ahead] = WAITING[slot % WAITING.length];
            lie = { x: tee.x + Math.cos(h) * side + Math.sin(h) * ahead, z: tee.z - Math.sin(h) * side + Math.cos(h) * ahead };
          }
          idle(sceneState(lie, card.settings, card.finished && card.strokes < hole.par));
        }
        avatar.update(state!, false, delta, time);
        if (trailLeft > 0 && (trailLeft -= delta) <= 0) trail.visible = false;
      }
      const body = avatar.body();
      if (body) {
        const p = body.model.group.position;
        tag.position.set(p.x, p.y + 2.25 * body.model.height + 0.2, p.z);
        const size = THREE.MathUtils.clamp(camera.position.distanceTo(tag.position) * 0.045, 0.35, 6);
        tag.scale.set(size * 512 / 96, size, 1);
      }
    },
    dispose() {
      avatar.dispose();
      scene.remove(disc, tag, ring, trail);
      disc.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      discModel.dispose();
      tag.material.map?.dispose(); tag.material.dispose();
      for (const o of [ring, trail]) { o.geometry.dispose(); o.material.dispose(); }
    },
  };
}

/** Shows the other players on a multiplayer card and shares this player's throws. */
export function createRemotePlayers(scene: THREE.Scene, canvas: HTMLCanvasElement, hole: Hole, shadows: boolean) {
  const live = canvas.getAttribute("aria-label") === "3D disc golf course";
  const remotes = new Map<string, ReturnType<typeof createRemote>>();
  const stop = live ? onCardThrow((t) => remotes.get(t.id)?.throw(t)) : () => {};
  const clear = () => { remotes.forEach((r) => r.dispose()); remotes.clear(); };
  return {
    play(state: SceneState, sim: Simulation) {
      if (live && state.settings) reportThrow(state.lie, state.settings, sim);
    },
    update(delta: number, time: number, camera: THREE.Camera) {
      if (!live) return;
      const card = currentCard(), mine = localCard();
      if (!card || !mine || card.course.holes[mine.index]?.id !== hole.id) { if (remotes.size) clear(); return; }
      const others = card.players.filter((p) => !p.self && p.state && p.state.match === card.match && p.state.index === mine.index);
      for (const [id, r] of remotes) {
        const p = others.find((o) => o.id === id);
        if (!p || p.color !== r.player.color || p.name !== r.player.name || JSON.stringify(p.avatar) !== JSON.stringify(r.player.avatar)) {
          r.dispose(); remotes.delete(id);
        }
      }
      others.forEach((p, slot) => {
        let r = remotes.get(p.id);
        if (!r) { r = createRemote(scene, hole, shadows, p); remotes.set(p.id, r); }
        r.update(p.state!, slot, delta, time, camera);
      });
    },
    camera(desired: THREE.Vector3, look: THREE.Vector3) {
      const id = currentCard()?.watching;
      return Boolean(id && remotes.get(id)?.camera(desired, look));
    },
    dispose() { stop(); clear(); },
  };
}
