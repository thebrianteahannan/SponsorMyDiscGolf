import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { createThrowRig } from "./throwAnimation";
import type { SceneState } from "@/components/game/gameScene";
import { teeOf, type Hole } from "@/lib/game/holes";
import { applyDirtRub, DIRT_DURATION } from "./dirtAnimation";
import { terrainHeight } from "@/lib/game/terrain";
import { createSandbagModel, SANDBAG_SIZE } from "./sandbagModel";
import { BAG, BAG_POCKET } from "@/components/game/discBagModel";

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const shortest = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const yawOf = (dir: THREE.Vector3) => Math.atan2(-dir.x, -dir.z);

const GRAB = 0.55;
const READY = 1.35;
const TOSS = 2.1;
const TOSS_TIME = 0.75;
const TOSSES = 3;
const DONE = TOSS + TOSS_TIME * TOSSES;
const RETURN = DONE + 0.8;
export const SANDBAG_DURATION = RETURN + 0.35;

export type SandbagControl = { start: (dirt?: boolean) => void; active: () => boolean; elapsed: () => number; dirt: () => boolean };

export function createSandbagAnimation(scene: THREE.Scene, shadows: boolean, hole?: Hole) {
  const sandbag = createSandbagModel(shadows);
  sandbag.group.visible = false;
  scene.add(sandbag.group, sandbag.dust);
  let elapsed = -1;
  let lie: { x: number; z: number } | null = null;
  let lastToss = -1;
  let hidden: THREE.Object3D | null = null;
  const stand = new THREE.Vector3();
  const toward = new THREE.Vector3();
  const view = new THREE.Vector3();
  const focus = new THREE.Vector3();
  let height = 1;

  let dirt = false;
  const control: SandbagControl = {
    dirt: () => dirt,
    start: (useDirt = false) => {
      if (elapsed >= 0) return;
      dirt = useDirt && Boolean(hole);
      elapsed = 0;
      lie = null;
      lastToss = -1;
    },
    active: () => elapsed >= 0,
    elapsed: () => elapsed,
  };

  function pocket(bag: THREE.Object3D, side: number) {
    // Sit in the front pocket on the side nearest the player.
    return bag.localToWorld(new THREE.Vector3(side * BAG_POCKET.x, BAG_POCKET.y, BAG_POCKET.z));
  }

  function layout(bag: THREE.Object3D, state: SceneState) {
    bag.updateMatrixWorld(true);
    const bagRight = new THREE.Vector3(1, 0, 0).applyQuaternion(bag.quaternion);
    const toLie = new THREE.Vector3(state.lie.x - bag.position.x, 0, -state.lie.z - bag.position.z);
    const side = toLie.dot(bagRight) > 0 ? -1 : 1;
    toward.copy(bagRight).multiplyScalar(side);
    stand.copy(bag.position).addScaledVector(toward, -BAG.stand - 0.14);
    // Watch from the player's open side, keeping the bag in view beside them.
    const a = state.aim * Math.PI / 180;
    const back = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    back.addScaledVector(toward, -back.dot(toward));
    if (back.lengthSq() < 0.01) back.set(-toward.z, 0, toward.x);
    view.copy(back.normalize()).addScaledVector(toward, -0.55).normalize();
    return -side;
  }

  function stow(bag: THREE.Object3D, side: number) {
    sandbag.group.position.copy(pocket(bag, side));
    sandbag.group.quaternion.setFromEuler(new THREE.Euler(-0.15, bag.rotation.y, 0, "YXZ"));
    sandbag.group.scale.setScalar(0.75);
    sandbag.group.visible = bag.visible;
  }

  function stop() {
    elapsed = -1;
    lie = null;
    sandbag.clearDust();
    if (hidden) hidden.visible = true;
    hidden = null;
  }

  return {
    active: control.active,
    /** Returns true while the player is using the sand bag. */
    update(model: AvatarModel, rig: ReturnType<typeof createThrowRig>, state: SceneState, disc: THREE.Object3D, bag: THREE.Object3D | undefined, busy: boolean, delta: number) {
      if (!bag) {
        stop();
        sandbag.group.visible = false;
        return false;
      }
      bag.userData.sandbag = control;
      sandbag.setSponsor(state.avatar?.sandbagSponsor ?? "");
      const side = layout(bag, state);
      if (elapsed >= 0) {
        if (busy || (lie && Math.hypot(lie.x - state.lie.x, lie.z - state.lie.z) > 0.01)) stop();
        else {
          lie ??= { ...state.lie };
          elapsed += delta;
          if (elapsed >= (dirt ? DIRT_DURATION : SANDBAG_DURATION)) stop();
        }
      }
      if (elapsed < 0) {
        stow(bag, side);
        return false;
      }

      if (dirt && hole) {
        stow(bag, side);
        height = model.height;
        const elevation = terrainHeight(hole, state.lie);
        const rub = applyDirtRub(model, rig, teeOf(hole), bag, elapsed, view, focus);
        focus.y += elevation;
        const beat = Math.floor(elapsed * 4);
        if ((rub.rubbing || rub.together) && beat !== lastToss) {
          lastToss = beat;
          sandbag.puff(rub.hand.clone().add(new THREE.Vector3(0, elevation + 0.03, 0)), rub.rubbing ? 12 : 6, "#b08a62");
        }
        sandbag.updateDust(delta);
        if (!state.settings?.needsDisc) {
          hidden = disc;
          disc.visible = false;
        }
        return true;
      }

      const t = elapsed;
      const elevation = terrainHeight(hole, state.lie);
      const ground = (p: THREE.Vector3) => terrainHeight(hole, { x: p.x, z: -p.z }) - elevation;
      height = model.height;
      const up = smooth((t - GRAB) / (READY - GRAB)) * (1 - smooth((t - DONE) / (RETURN - DONE)));
      const reach = smooth(t / GRAB) * (1 - smooth((t - RETURN) / (SANDBAG_DURATION - RETURN)));

      const player = stand.clone().addScaledVector(toward, -0.15 * up);
      player.y = ground(player);
      const faceBag = yawOf(toward);
      const yaw = faceBag + shortest(faceBag, yawOf(view)) * up;
      const facing = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const across = new THREE.Vector3(-facing.z, 0, facing.x);
      model.group.position.copy(player);
      model.group.rotation.set(0, yaw, 0);
      const bend = 1 - up;
      model.body.position.set(0, -0.03 - 0.2 * bend, 0.04 * bend);
      model.body.quaternion.identity();
      model.torso.rotation.set(-0.08 - 1.0 * bend, 0, 0, "YXZ");
      model.head.rotation.set(0.12 * bend - 0.28 * up, 0, 0);
      model.group.updateMatrixWorld(true);

      const point = (x: number, f: number, y: number) => {
        const p = player.clone().addScaledVector(across, x).addScaledVector(facing, f);
        p.y = ground(p) + y;
        return p;
      };
      const width = model.arms[1].position.x / 0.27;
      const feet: [THREE.Vector3, THREE.Vector3] = [point(-0.16 * width, 0.06, 0.08), point(0.16 * width, -0.06, 0.08)];

      const stash = pocket(bag, side);
      stash.y -= elevation;
      const handY = 0.1 + 0.98 * height;
      const front = 0.36 * height;
      const rightSpot = point(0.14, front, handY);
      const leftSpot = point(-0.14, front, handY);

      let rightHand = rightSpot.clone();
      let leftHand = leftSpot.clone();
      const held = new THREE.Vector3();
      let wobble = 0;
      const toss = (t - TOSS) / TOSS_TIME;
      if (t < TOSS) {
        // Hold the sand bag up in front of the chest.
        const show = smooth((t - READY + 0.2) / 0.3) * (1 - smooth((t - TOSS + 0.3) / 0.3));
        rightHand = rightSpot.clone().lerp(point(0.04, front + 0.04, handY + 0.12), show);
        leftHand = leftSpot.clone().lerp(point(-0.24 * width, 0.12, 0.95 * height), show);
        held.copy(rightHand);
      } else if (t < DONE) {
        const index = Math.floor(toss);
        const phase = toss - index;
        const fromRight = index % 2 === 0;
        const from = fromRight ? rightSpot : leftSpot;
        const to = fromRight ? leftSpot : rightSpot;
        const flight = THREE.MathUtils.clamp((phase - 0.15) / 0.7, 0, 1);
        const lift = Math.sin(Math.PI * Math.min(1, phase / 0.3)) * 0.05;
        const catchDip = Math.sin(Math.PI * THREE.MathUtils.clamp((phase - 0.8) / 0.2, 0, 1)) * 0.04;
        (fromRight ? rightHand : leftHand).y += lift;
        (fromRight ? leftHand : rightHand).y -= catchDip;
        held.copy(from).lerp(to, flight);
        held.y += Math.sin(Math.PI * flight) * 0.2 + (flight === 0 ? lift : 0) - (flight === 1 ? catchDip : 0);
        wobble = Math.sin(Math.PI * flight) * (fromRight ? 0.5 : -0.5);
        if (phase >= 0.85 && lastToss !== index) {
          lastToss = index;
          sandbag.puff(to.clone().addScaledVector(facing, 0.08).add(new THREE.Vector3(0, elevation + 0.06, 0)), 40);
        }
      } else {
        // The last toss lands in the left hand, so pass it back to the right.
        const pass = smooth((t - DONE) / 0.25);
        rightHand = leftSpot.clone().addScaledVector(across, 0.08).lerp(rightSpot, pass);
        held.copy(leftSpot).lerp(rightSpot, pass);
      }

      const idleRight = point(0.1, 0.4, 0.85);
      const target = idleRight.lerp(stash, reach).lerp(rightHand, up);
      const restLeft = point(-0.2 * width, 0.24, 0.58 * height);
      const actual = rig.holdOut(target, { feet, footYaw: [0.1, -0.1], leftHand: restLeft.lerp(leftHand, up), leftLift: 0 });

      const holding = t >= GRAB && t < RETURN;
      if (holding) {
        const at = up < 1 ? actual.clone().lerp(held, smooth((up - 0.6) / 0.4)) : held.clone();
        at.y += SANDBAG_SIZE * 0.45 + elevation;
        at.addScaledVector(facing, 0.05);
        sandbag.group.position.copy(at);
        sandbag.group.rotation.set(0, Math.atan2(facing.x, facing.z), wobble, "YXZ");
        sandbag.group.scale.setScalar(1);
        sandbag.group.visible = true;
      } else {
        stow(bag, side);
      }
      sandbag.updateDust(delta);

      focus.copy(player).addScaledVector(facing, 0.15);
      focus.y = player.y + elevation + 0.1 + 0.95 * height;
      if (!state.settings?.needsDisc) {
        hidden = disc;
        disc.visible = false;
      }
      return true;
    },
    camera(desired: THREE.Vector3, look: THREE.Vector3, aspect: number, state: SceneState) {
      if (elapsed < 0 || !lie || Math.hypot(lie.x - state.lie.x, lie.z - state.lie.z) > 0.01) return false;
      const close = dirt
        ? smooth(elapsed / 0.5) * (1 - smooth((elapsed - DIRT_DURATION + 0.6) / 0.6))
        : smooth(elapsed / 0.6) * (1 - smooth((elapsed - DONE - 0.2) / (SANDBAG_DURATION - DONE - 0.2)));
      const distance = (aspect < 1 ? (dirt ? 3.4 : 2.6) : 2.5) * Math.max(0.9, height);
      const eye = focus.clone().addScaledVector(view, distance);
      const floor = terrainHeight(hole, { x: eye.x, z: -eye.z });
      eye.y = Math.max(focus.y + 0.25, floor + 0.8);
      if (hole?.canopy) eye.y = Math.min(eye.y, Math.max(floor + 0.8, terrainHeight(hole, state.lie) + hole.canopy.height - 0.45));
      desired.lerp(eye, close);
      look.lerp(focus.clone().add(new THREE.Vector3(0, aspect < 1 ? -0.35 : -0.1, 0)), close);
      return true;
    },
    stop,
    dispose() {
      stop();
      sandbag.dispose();
    },
  };
}
