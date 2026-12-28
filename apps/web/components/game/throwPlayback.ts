import * as THREE from "three";
import type { Motion } from "@/components/avatar/gameAvatar";
import type { ThrowMode } from "@/components/avatar/throwAnimation";
import { DISCS, type Frame, type Simulation, type ThrowSettings } from "@/lib/game/physics";
import type { SceneState } from "./gameScene";
import { BASKET_DISC_SCALE, type Point } from "@/lib/game/holes";
import { canChoosePutt } from "@/lib/game/upshots";

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

type PlaybackAvatar = {
  update: (state: SceneState, flying: boolean, delta: number, time: number) => void;
  throwDisc: (state: SceneState, mode: ThrowMode) => void;
  finish: () => void;
  motion: () => Motion | null;
  grip: () => { hand: THREE.Vector3; grip: THREE.Vector3 } | null;
  holdGrip?: (forehand: boolean, power?: boolean) => void;
  holdBackhand?: (preferred: THREE.Vector3) => void;
};

export function getThrowMode(state: SceneState, basket: Point, tee?: Point): ThrowMode {
  const remaining = Math.hypot(basket.x - state.lie.x, basket.z - state.lie.z);
  const type = DISCS.find((d) => d.id === state.settings?.discId)?.type;
  const groundThrow = state.settings?.throwType === "roller" || state.settings?.throwType === "skip";
  if (canChoosePutt(remaining) && state.settings?.puttType) return state.settings.puttType;
  if (!groundThrow && remaining <= 10 && (type === "Putter" || type === "Approach")) return "putt";
  const onTee = tee ? Math.hypot(tee.x - state.lie.x, tee.z - state.lie.z) < 0.1 : false;
  if (remaining <= 30 && !onTee) return "short";
  return remaining <= 30 || (state.settings?.velocity ?? 50) < 30 ? "approach" : "drive";
}

export function createThrowPlayback(avatar: PlaybackAvatar, disc: THREE.Group, basket: Point, tee?: Point) {
  let released = false;
  let flightTime = 0;
  const offset = new THREE.Vector3();
  const releaseQuaternion = new THREE.Quaternion();
  let releaseScale = 1;
  let basketContact: Frame | null = null;
  let holed = false;
  let passedContact = false;
  let contactTime = 0;

  function hold() {
    const grip = avatar.grip();
    const motion = avatar.motion();
    if (!grip || !motion) return;
    const settings: ThrowSettings | undefined = motion.settings;
    const hand = settings?.style === "forehand" ? -1 : 1;
    const t = motion.time / motion.release;
    const align = (motion.mode === "putt" && settings?.style !== "forehand") || motion.mode === "jump" || motion.mode === "step" || motion.mode === "long"
      ? smooth(t / 0.22)
      : smooth((t - 0.75) / 0.25);
    const yaw = Math.atan2(-grip.grip.x, -grip.grip.z);
    const target = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      (settings?.nose ?? 0) * Math.PI / 180,
      -motion.aim,
      -(settings?.hyzer ?? 0) * hand * Math.PI / 180,
      "YXZ",
    ));
    const carried = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0, "YXZ"));
    disc.quaternion.copy(carried.slerp(target, align));
    if (settings?.style === "backhand" && (motion.mode === "drive" || motion.mode === "approach" || motion.mode === "short")) {
      // Tilt the carried disc with the body from the start of the reach back.
      const tiltWeight = smooth((t - 0.30) / 0.38);
      const tilted = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(-Math.sin(motion.aim), 0, Math.cos(motion.aim)),
        -settings.hyzer * Math.PI / 180 * tiltWeight,
      );
      disc.quaternion.copy(tilted.multiply(carried).slerp(target, align));
    }
    disc.scale.setScalar(0.8);
    const outward = grip.grip.clone().negate();
    const normal = new THREE.Vector3(0, 1, 0).applyQuaternion(disc.quaternion);
    outward.addScaledVector(normal, -outward.dot(normal)).normalize();
    disc.position.copy(grip.hand)
      .addScaledVector(outward, -0.29)
      .addScaledVector(normal, 0.018);
    disc.visible = true;
    const backhand = settings?.style !== "forehand" && (motion.mode === "drive" || motion.mode === "approach" || motion.mode === "short");
    if (backhand) avatar.holdBackhand?.(grip.grip);
    avatar.holdGrip?.(settings?.style === "forehand" && motion.mode !== "jump" && motion.mode !== "step", backhand);
  }

  function releaseBlend(f: Frame, first: Frame, time: number) {
    const blend = smooth(time / 0.65);
    const mode = avatar.motion()?.mode;
    if (mode !== "putt" && mode !== "long" && mode !== "jump" && mode !== "step") return blend;
    // Remove the release offset well before a putt reaches the basket.
    const total = Math.hypot(basket.x - first.x, basket.z - first.z);
    const remaining = Math.hypot(basket.x - f.x, basket.z - f.z);
    return Math.max(blend, smooth((1 - remaining / Math.max(total, 0.001)) / 0.6));
  }

  return {
    start(state: SceneState) {
      const mode = getThrowMode(state, basket, tee);
      released = false;
      flightTime = 0;
      offset.set(0, 0, 0);
      avatar.throwDisc(state, mode);
    },
    /** Advances the flight clock and returns false while the avatar is still holding the disc. */
    advance(animation: { elapsed: number; sim: Simulation }, state: SceneState, delta: number, time: number) {
      const zap = animation.sim.lightning?.target === "player";
      const before = avatar.motion();
      if (zap && before && before.time >= before.release * 0.45) return true;
      avatar.update(state, true, delta, time);
      const motion = avatar.motion();
      if (zap && motion && motion.time >= motion.release * 0.45) return true;
      if (motion && motion.time < motion.release) {
        hold();
        return false;
      }
      if (!released) {
        released = true;
        releaseQuaternion.copy(disc.quaternion);
        releaseScale = disc.scale.x;
        flightTime = 0;
        const sim = animation.sim;
        holed = sim.outcome === "holed";
        const contact = sim.chainHit?.frame ?? sim.basketHit?.frame;
        const index = contact ?? (holed ? sim.frames.length - 1 : -1);
        basketContact = sim.frames[index] ?? null;
        contactTime = index * sim.dt;
        passedContact = false;
        offset.copy(disc.position);
        animation.elapsed = 0;
        return true;
      }
      animation.elapsed += delta * 1.35;
      flightTime += delta;
      passedContact = animation.elapsed >= contactTime;
      return true;
    },
    place(placeDisc: (f: Frame) => void, focus: Frame, first: Frame) {
      placeDisc(focus);
      if (flightTime === 0) {
        placeDisc(first);
        offset.sub(disc.position);
        placeDisc(focus);
      }
      const blend = releaseBlend(focus, first, flightTime);
      disc.position.addScaledVector(offset, 1 - blend);
      let size = THREE.MathUtils.lerp(releaseScale, 1, smooth(flightTime / 0.25));
      if (basketContact) {
        // Bring the disc to its true size relative to the basket as it arrives.
        const total = Math.hypot(basketContact.x - first.x, basketContact.z - first.z);
        const left = Math.hypot(basketContact.x - focus.x, basketContact.z - focus.z);
        const reach = Math.min(6, Math.max(0.5, total * 0.8));
        const near = passedContact ? (holed ? 1 : 1 - smooth(left / 0.6)) : smooth(1 - left / reach);
        size = THREE.MathUtils.lerp(size, BASKET_DISC_SCALE, near);
      }
      disc.scale.setScalar(size);
      if (flightTime < 0.15) {
        const target = disc.quaternion.clone();
        disc.quaternion.copy(releaseQuaternion).slerp(target, smooth(flightTime / 0.15));
      }
    },
    trail(frames: Frame[], index: number, dt: number, finished = false) {
      return frames.slice(0, index + 1).map((f, i) => {
        if (finished && i === index) return f;
        const remaining = 1 - releaseBlend(f, frames[0], i * dt / 1.35);
        if (remaining <= 0) return f;
        return {
          ...f,
          x: f.x + offset.x * remaining,
          y: f.y + offset.y * remaining,
          z: f.z - offset.z * remaining,
        };
      });
    },
    holdFinish() {
      const motion = avatar.motion();
      return Boolean(motion && (motion.mode === "putt" || motion.mode === "long" || motion.mode === "jump" || motion.mode === "step") && motion.time < motion.release * 1.38);
    },
    finish() {
      avatar.finish();
      disc.scale.setScalar(released && holed ? BASKET_DISC_SCALE : 1);
      basketContact = null;
      disc.visible = true;
    },
  };
}
