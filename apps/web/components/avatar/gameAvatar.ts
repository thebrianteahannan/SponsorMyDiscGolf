import * as THREE from "three";
import type { SceneState } from "@/components/game/gameScene";
import { DEFAULT_AVATAR } from "@/lib/game/avatar";
import type { ThrowSettings } from "@/lib/game/physics";
import { createAvatarModel, type AvatarModel } from "./avatarModel";
import { createThrowRig, throwDuration, type ThrowMode } from "./throwAnimation";
import { createThrowPlayback, getThrowMode } from "@/components/game/throwPlayback";
import { applyIdleStance } from "./idleStance";
import { applyPickDiscStance, resetBagDiscs, type BagPick } from "./pickDiscStance";
import { atBasket, createRetrieveDisc } from "./retrieveDisc";
import { createSandbagAnimation } from "./sandbagAnimation";
import { createMarshalAnimation } from "./marshalAnimation";
import { applyPutting } from "./puttingAnimation";
import { createGripHand } from "./gripHand";
import { holdBackhandDisc } from "./backhandGrip";
import { FT, type Hole, type Point } from "@/lib/game/holes";
import { getLowStance as getStraddle } from "@/lib/game/lowBranches";
import { applyStraddle } from "./straddleStance";
import { hasTerrain, terrainHeight } from "@/lib/game/terrain";

export type Motion = {
  time: number;
  release: number;
  mode: ThrowMode;
  settings?: ThrowSettings;
  origin: THREE.Vector3;
  aim: number;
  pathHeading: number;
};

export function createGameAvatar(scene: THREE.Scene, shadows: boolean, disc: THREE.Group, basket: Point, tee: Point, hole?: Hole, remote = false) {
  let model: AvatarModel | null = null;
  let rig: ReturnType<typeof createThrowRig> | null = null;
  let key = "";
  let motion: Motion | null = null;
  let grip: { hand: THREE.Vector3; grip: THREE.Vector3 } | null = null;
  let rigged = false;
  let gripHand: ReturnType<typeof createGripHand> | null = null;
  let idleTime = 0;
  let previousIdle = "";
  const retrieve = createRetrieveDisc(scene, basket, hole, remote);
  const sandbag = createSandbagAnimation(scene, shadows, hole);
  const marshal = createMarshalAnimation(scene, shadows, hole);

  function remove() {
    if (!model) return;
    scene.remove(model.group);
    model.dispose();
    model = null;
    rig = null;
    gripHand = null;
    key = "";
    rigged = false;
  }

  function headingFor(state: SceneState) {
    // The tee pad runs along the hole's initial forward direction.
    return Math.hypot(state.lie.x - tee.x, state.lie.z - tee.z) < 0.1
      ? 0
      : state.aim * Math.PI / 180;
  }

  function resetRig() {
    gripHand?.hide();
    if (rig && rigged) rig.enable(false);
    rigged = false;
  }

  const api = {
    update(state: SceneState, flying: boolean, delta: number, time: number) {
      const avatar = state.avatar ?? DEFAULT_AVATAR;
      const nextKey = avatar ? JSON.stringify(avatar) : "";
      if (nextKey !== key) {
        remove();
        if (avatar) {
          model = createAvatarModel(avatar, shadows);
          model.group.name = remote ? "remote-avatar" : "game-avatar";
          rig = createThrowRig(model, shadows);
          gripHand = createGripHand(model, rig.rightHand, shadows);
          scene.add(model.group);
        }
        key = nextKey;
      }
      if (!model || !rig) return;

      const [left, right] = model.arms;
      const bag = remote ? undefined : scene.getObjectByName("disc-bag");
      const gimme = Math.hypot(tee.x - state.lie.x, tee.z - state.lie.z) >= 0.1 &&
        Math.hypot(basket.x - state.lie.x, basket.z - state.lie.z) <= 5 * FT + 0.0001;
      const pick = bag?.userData.pick as BagPick | undefined;
      const picking = Boolean(bag && !flying && !motion && ((state.settings?.needsDisc && !gimme) || pick?.pull));
      model.group.visible = !pick?.browsing;
      marshal.remember(model);
      if (!picking || sandbag.active() || marshal.active()) resetBagDiscs(bag, state.settings && !state.settings.needsDisc ? state.settings.discId : undefined);
      if (motion || flying || atBasket(state, basket)) sandbag.update(model, rig, state, disc, bag, true, delta);
      if (motion) {
        motion.time += delta;
        const t = motion.time / motion.release;
        const lie = {
          x: motion.origin.x + Math.cos(motion.aim) * 0.45,
          z: -motion.origin.z - Math.sin(motion.aim) * 0.45,
        };
        const straddle = hole && motion.settings ? getStraddle(hole, lie, { ...motion.settings, aim: motion.aim * 180 / Math.PI }) : null;
        if (t < 1.55 || (flying && straddle)) {
          const customPutt = (motion.mode === "putt" || motion.mode === "long") && motion.settings?.style !== "forehand";
          grip = straddle
            ? applyStraddle(model, rig, straddle, lie, motion.settings, t, motion.mode === "putt" || motion.mode === "long" || motion.mode === "jump" || motion.mode === "step")
            : customPutt
              ? applyPutting(model, rig.holdOut, motion.settings, t, motion.origin, motion.aim)
              : rig.apply(motion.settings, motion.mode, t, motion.origin, motion.aim, motion.pathHeading);
          if (t >= 1) gripHand?.hide();
          rigged = true;
          model.heldDisc.visible = false;
          return;
        }
        resetRig();
      }

      if (!flying) {
        const a = (state.aim * Math.PI) / 180;
        // Stand slightly beside the throwing line so the disc and trajectory remain visible.
        model.group.position.set(
          state.lie.x - Math.cos(a) * 0.45,
          0,
          -(state.lie.z + Math.sin(a) * 0.45),
        );
        model.group.rotation.y = -a;
      }

      model.body.position.y = Math.sin(time * 2) * 0.008;
      model.torso.rotation.set(0, 0, 0);
      left.rotation.set(0, 0, -0.1);
      right.rotation.set(0, 0, 0.1);
      model.heldDisc.visible = false;
      if (!flying && !motion && atBasket(state, basket)) {
        retrieve.update(model, rig, gripHand, disc, state, delta);
        rigged = true;
        previousIdle = "";
        return;
      }
      retrieve.stop();
      if (!flying) disc.scale.setScalar(1);
      if (!flying && !motion && marshal.update(model, rig, state, disc, bag, delta)) {
        gripHand?.hide();
        rigged = true;
        previousIdle = "";
        return;
      }
      if (!flying && !motion && sandbag.update(model, rig, state, disc, bag, false, delta)) {
        gripHand?.hide();
        rigged = true;
        previousIdle = "";
        return;
      }
      if (picking && bag) {
        applyPickDiscStance(model, rig, state, disc, bag, time, hole);
        gripHand?.hide();
        rigged = true;
        previousIdle = "";
        return;
      }
      if (!flying) {
        const mode = getThrowMode(state, basket, tee);
        const idleKey = `${state.lie.x},${state.lie.z},${state.settings?.style ?? "backhand"},${mode}`;
        if (idleKey !== previousIdle) {
          idleTime = 0;
          previousIdle = idleKey;
        } else {
          idleTime += delta;
        }
        const straddle = hole ? getStraddle(hole, state.lie, state.settings) : null;
        if (straddle) {
          const putting = mode === "putt" || mode === "long" || mode === "jump" || mode === "step";
          const held = applyStraddle(model, rig, straddle, state.lie, state.settings, null, putting);
          const normal = new THREE.Vector3(0, 1, 0).applyQuaternion(disc.quaternion);
          const direction = held.grip.clone().addScaledVector(normal, -held.grip.dot(normal)).normalize();
          disc.position.copy(held.hand).addScaledVector(direction, 0.345).addScaledVector(normal, 0.018);
        } else if (((mode === "putt" || mode === "long") ||
          (state.settings?.needsDisc && Math.hypot(basket.x - state.lie.x, basket.z - state.lie.z) <= 10 &&
            state.settings.throwType !== "roller" && state.settings.throwType !== "skip")) &&
          state.settings?.style !== "forehand") {
          const a = state.aim * Math.PI / 180;
          const origin = new THREE.Vector3(
            state.lie.x - Math.cos(a) * 0.45, 0,
            -(state.lie.z + Math.sin(a) * 0.45),
          );
          const held = applyPutting(model, rig.holdOut, state.settings, null, origin, a);
          const normal = new THREE.Vector3(0, 1, 0).applyQuaternion(disc.quaternion);
          const direction = held.grip.clone().addScaledVector(normal, -held.grip.dot(normal)).normalize();
          disc.position.copy(held.hand).addScaledVector(direction, 0.29).addScaledVector(normal, 0.018);
        } else {
          applyIdleStance(model, rig, state, disc, mode, idleTime);
        }
        gripHand?.show(disc, state.settings?.style === "forehand" && mode !== "jump" && mode !== "step",
          mode === "drive" || mode === "approach" || mode === "short");
        rigged = true;
      }
      const heldMaterial = model.heldDisc.material as THREE.MeshStandardMaterial;
      const source = disc.children[0]?.children[0] as THREE.Mesh | undefined;
      const dyeMap = state.settings?.dye && source ? (source.material as THREE.MeshStandardMaterial).map : null;
      if (heldMaterial.map !== dyeMap) {
        heldMaterial.map = dyeMap;
        heldMaterial.needsUpdate = true;
      }
      heldMaterial.color.set(dyeMap ? "#ffffff" : state.color);
    },
    throwDisc(state: SceneState, mode: ThrowMode) {
      const aim = state.aim * Math.PI / 180;
      motion = {
        time: 0,
        release: throwDuration(state.settings, mode),
        mode,
        settings: state.settings ? { ...state.settings } : undefined,
        origin: new THREE.Vector3(
          state.lie.x - Math.cos(aim) * 0.45,
          0,
          -(state.lie.z + Math.sin(aim) * 0.45),
        ),
        aim,
        pathHeading: headingFor(state),
      };
      grip = null;
    },
    finish() {
      previousIdle = "";
      motion = null;
      grip = null;
      resetRig();
    },
    motion: () => motion,
    grip: () => grip,
    holdGrip(forehand: boolean, power = false) {
      gripHand?.show(disc, forehand, power);
    },
    holdBackhand(preferred: THREE.Vector3) {
      if (rig) holdBackhandDisc(disc, rig.rightHand, preferred, 0.4);
    },
    position: () => model?.group.position ?? null,
    body: () => model && rig ? { model, rig, release: () => gripHand?.hide() } : null,
    dispose: () => { sandbag.dispose(); marshal.dispose(); remove(); },
  };
  if (hasTerrain(hole)) {
    const update = api.update;
    let elevation = 0;
    let elevated: AvatarModel | null = null;
    api.update = (state, flying, delta, time) => {
      if (model && elevated === model) {
        model.group.position.y -= elevation;
        model.group.updateMatrixWorld(true);
      }
      const previousGrip = grip;
      update(state, flying, delta, time);
      elevation = terrainHeight(hole, state.lie);
      if (motion) {
        const a = motion.aim;
        elevation = terrainHeight(hole, {
          x: motion.origin.x + Math.cos(a) * 0.45,
          z: -motion.origin.z - Math.sin(a) * 0.45,
        });
      }
      const current = model as AvatarModel | null;
      elevated = current;
      if (current) {
        current.group.position.y += elevation;
        current.group.updateMatrixWorld(true);
      }
      if (!flying) disc.position.y += elevation;
      if (grip && grip !== previousGrip) {
        grip = { ...grip, hand: grip.hand.clone().add(new THREE.Vector3(0, elevation, 0)) };
      }
    };
  }
  return Object.assign(api, { playback: createThrowPlayback(api, disc, basket, tee), retrieve, sandbag, marshal });
}
