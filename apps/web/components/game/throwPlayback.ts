import * as THREE from "three";
import type { Motion } from "@/components/avatar/gameAvatar";
import type { ThrowMode } from "@/components/avatar/throwAnimation";
import { DISCS, type Frame, type ThrowSettings } from "@/lib/game/physics";
import type { SceneState } from "./gameScene";
import type { Point } from "@/lib/game/holes";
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
  position: () => THREE.Vector3 | null;
};

export function getThrowMode(state: SceneState, basket: Point): ThrowMode {
  const remaining = Math.hypot(basket.x - state.lie.x, basket.z - state.lie.z);
  const type = DISCS.find((d) => d.id === state.settings?.discId)?.type;
  if (canChoosePutt(remaining) && state.settings?.puttType) return state.settings.puttType;
  return remaining <= 10 && (type === "Putter" || type === "Approach")
    ? "putt"
    : remaining <= 30 || (state.settings?.velocity ?? 50) < 30 ? "approach" : "drive";
}

export function createThrowPlayback(avatar: PlaybackAvatar, disc: THREE.Group, basket: Point) {
  let released = false;
  let flightTime = 0;
  const offset = new THREE.Vector3();
  const releaseQuaternion = new THREE.Quaternion();
  let releaseScale = 1;

  function hold() {
    const grip = avatar.grip();
    const motion = avatar.motion();
    if (!grip || !motion) return;
    const settings: ThrowSettings | undefined = motion.settings;
    const hand = settings?.style === "forehand" ? -1 : 1;
    const t = motion.time / motion.release;
    const align = (motion.mode === "putt" && settings?.style !== "forehand") || motion.mode === "jump" || motion.mode === "step"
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
    if (settings?.style === "backhand" && (motion.mode === "drive" || motion.mode === "approach")) {
      // Tilt the carried disc with the body from the start of the reach back.
      const tiltWeight = smooth((t - 0.30) / 0.38);
      const tilted = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(-Math.sin(motion.aim), 0, Math.cos(motion.aim)),
        -settings.hyzer * Math.PI / 180 * tiltWeight,
      );
      disc.quaternion.copy(tilted.multiply(carried).slerp(target, align));
    }
    disc.scale.setScalar(0.8);
    disc.position.copy(grip.hand).addScaledVector(grip.grip, 0.19);
    disc.visible = true;
  }

  return {
    start(state: SceneState) {
      const mode = getThrowMode(state, basket);
      released = false;
      flightTime = 0;
      offset.set(0, 0, 0);
      avatar.throwDisc(state, mode);
    },
    /** Advances the flight clock and returns false while the avatar is still holding the disc. */
    advance(animation: { elapsed: number }, state: SceneState, delta: number, time: number) {
      avatar.update(state, true, delta, time);
      const motion = avatar.motion();
      if (motion && motion.time < motion.release) {
        hold();
        return false;
      }
      if (!released) {
        released = true;
        releaseQuaternion.copy(disc.quaternion);
        releaseScale = disc.scale.x;
        flightTime = 0;
        offset.copy(disc.position);
        animation.elapsed = 0;
        return true;
      }
      animation.elapsed += delta * 1.35;
      flightTime += delta;
      return true;
    },
    place(placeDisc: (f: Frame) => void, focus: Frame, first: Frame) {
      placeDisc(focus);
      if (flightTime === 0) {
        placeDisc(first);
        offset.sub(disc.position);
        placeDisc(focus);
      }
      const blend = smooth(flightTime / 0.65);
      disc.position.addScaledVector(offset, 1 - blend);
      disc.scale.setScalar(THREE.MathUtils.lerp(releaseScale, 1, smooth(flightTime / 0.25)));
      if (flightTime < 0.15) {
        const target = disc.quaternion.clone();
        disc.quaternion.copy(releaseQuaternion).slerp(target, smooth(flightTime / 0.15));
      }
    },
    camera(state: SceneState, desired: THREE.Vector3, desiredLook: THREE.Vector3) {
      const motion = avatar.motion();
      if (!motion || state.camera === "overview") return false;
      const putt = motion.mode === "putt" || motion.mode === "jump" || motion.mode === "step";
      const followThrough = motion.settings?.style === "forehand" ? 0.18 : 0.35;
      if (!putt && motion.time > motion.release + followThrough) return false;
      const position = avatar.position() ?? motion.origin;
      const fx = Math.sin(motion.aim);
      const fz = Math.cos(motion.aim);
      if (putt) {
        // Keep the putter and the line toward the basket in view through the follow-through.
        desired.set(position.x - fx * 1.9 + fz * 2.8, 1.9, position.z + fz * 1.9 + fx * 2.8);
        desiredLook.set(position.x + fx * 1.0, 1.05, position.z - fz * 1.0);
        return true;
      }
      // Show the backhand from the side facing the player's chest, so the disc
      // remains visible as it crosses the body.
      const backhand = motion.settings?.style !== "forehand";
      const side = backhand ? 3.1 : 2.65;
      const back = backhand ? -0.6 : 2.35;
      desired.set(
        position.x - fx * back + fz * side,
        backhand ? 3.3 : 2.35,
        position.z + fz * back + fx * side,
      );
      desiredLook.set(position.x, 0.95, position.z);
      return true;
    },
    trail(frames: Frame[], index: number, dt: number, finished = false) {
      return frames.slice(0, index + 1).map((f, i) => {
        if (finished && i === index) return f;
        const remaining = 1 - smooth((i * dt / 1.35) / 0.65);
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
      return Boolean(motion && (motion.mode === "putt" || motion.mode === "jump" || motion.mode === "step") && motion.time < motion.release * 1.38);
    },
    finish() {
      avatar.finish();
      disc.scale.setScalar(1);
      disc.visible = true;
    },
  };
}
