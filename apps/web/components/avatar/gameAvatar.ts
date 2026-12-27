import * as THREE from "three";
import type { SceneState } from "@/components/game/gameScene";
import { DEFAULT_AVATAR } from "@/lib/game/avatar";
import type { ThrowSettings } from "@/lib/game/physics";
import { createAvatarModel, type AvatarModel } from "./avatarModel";
import { createThrowRig, throwDuration, type ThrowMode } from "./throwAnimation";
import { createThrowPlayback } from "@/components/game/throwPlayback";
import type { Point } from "@/lib/game/holes";

export type Motion = {
  time: number;
  release: number;
  mode: ThrowMode;
  settings?: ThrowSettings;
  origin: THREE.Vector3;
  aim: number;
  pathHeading: number;
};

export function createGameAvatar(scene: THREE.Scene, shadows: boolean, disc: THREE.Group, basket: Point, tee: Point) {
  let model: AvatarModel | null = null;
  let rig: ReturnType<typeof createThrowRig> | null = null;
  let key = "";
  let motion: Motion | null = null;
  let grip: { hand: THREE.Vector3; grip: THREE.Vector3 } | null = null;
  let rigged = false;

  function remove() {
    if (!model) return;
    scene.remove(model.group);
    model.dispose();
    model = null;
    rig = null;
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
          rig = createThrowRig(model, shadows);
          scene.add(model.group);
        }
        key = nextKey;
      }
      if (!model || !rig) return;

      const [left, right] = model.arms;
      if (motion) {
        motion.time += delta;
        const t = motion.time / motion.release;
        if (t < 1.55) {
          grip = rig.apply(motion.settings, motion.mode, t, motion.origin, motion.aim, motion.pathHeading);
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
      if (!flying) {
        const a = state.aim * Math.PI / 180;
        const forward = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
        const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const hand = state.settings?.style === "forehand" ? -1 : 1;
        const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(
          (state.settings?.nose ?? 0) * Math.PI / 180,
          -a,
          -(state.settings?.hyzer ?? 0) * hand * Math.PI / 180,
          "YXZ",
        ));
        // Hold the near rim of the disc at the start of the aiming line.
        const target = new THREE.Vector3(state.lie.x, 1.5, -state.lie.z)
          .addScaledVector(forward, 0.5)
          .add(new THREE.Vector3(-0.16, -0.025, 0.205).applyQuaternion(rotation));
        // Stay to the left of the aiming line so the disc and trajectory remain visible.
        model.group.position.set(state.lie.x, 0, -state.lie.z)
          .addScaledVector(side, -0.60)
          .addScaledVector(forward, -0.08);
        model.group.position.y = 0;
        rig.holdOut(target);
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
      motion = null;
      grip = null;
      resetRig();
    },
    motion: () => motion,
    grip: () => grip,
    position: () => model?.group.position ?? null,
    dispose: remove,
  };
  return Object.assign(api, { playback: createThrowPlayback(api, disc, basket) });
}
