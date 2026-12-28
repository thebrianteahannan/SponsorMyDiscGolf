import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { createThrowRig } from "./throwAnimation";
import type { createGripHand } from "./gripHand";
import type { SceneState } from "@/components/game/gameScene";
import { BASKET_DISC_SCALE, BASKET_SCALE, type Hole, type Point } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";
import { basketClearance, basketLift } from "@/lib/game/raisedBasket";

const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const UP = new THREE.Vector3(0, 1, 0);
const CELEBRATION = 3.4;

export function atBasket(state: SceneState, basket: Point) {
  return Boolean(state.settings) && Math.hypot(state.lie.x - basket.x, state.lie.z - basket.z) < 0.05;
}

export function createRetrieveDisc(scene: THREE.Scene, basket: Point, hole?: Hole, remote = false) {
  let elapsed = 0;
  let active = false;
  let aim = 0;
  let celebrate = false;
  const center = new THREE.Vector3(basket.x, 0, -basket.z);
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const away = new THREE.Vector3();
  const player = new THREE.Vector3();

  function panels(open: boolean) {
    if (remote) return;
    for (const group of scene.children) {
      for (const panel of group.children) {
        if (!panel.userData.basketAd) continue;
        const dir = panel.position.clone().sub(center).setY(0).normalize();
        panel.visible = !open || (dir.dot(right) < 0.5 && dir.dot(forward) > -0.3);
      }
    }
  }

  let carried: THREE.Group | null = null;
  const raised = basketLift(hole);
  const standoff = hole?.raisedBasket ? Math.max(0.95, basketClearance(hole) + 0.2) : 0.95;

  function stop() {
    if (!active) return;
    carried?.scale.setScalar(1);
    carried = null;
    active = false;
    elapsed = 0;
    panels(false);
  }

  function begin(state: SceneState) {
    active = true;
    elapsed = 0;
    celebrate = Boolean(state.celebrate);
    aim = state.aim * Math.PI / 180;
    forward.set(Math.sin(aim), 0, -Math.cos(aim));
    right.set(Math.cos(aim), 0, Math.sin(aim));
    // Leave toward the side of the view and a little down the course.
    away.copy(right).addScaledVector(forward, -0.2).normalize();
    player.copy(center).addScaledVector(away, standoff);
  }

  const shortest = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const cheerAt = (t: number) => celebrate ? smooth((t - 2.1) / 0.45) * (1 - smooth((t - (1.9 + CELEBRATION - 0.45)) / 0.45)) : 0;
  const viewDir = () => forward.clone().negate().addScaledVector(right, -0.1).normalize();

  function update(
    model: AvatarModel,
    rig: ReturnType<typeof createThrowRig>,
    gripHand: ReturnType<typeof createGripHand> | null,
    disc: THREE.Group,
    state: SceneState,
    delta: number,
  ) {
    if (!active) begin(state);
    else elapsed += delta;
    panels(true);

    const elevation = terrainHeight(hole, basket);
    const ground = (p: THREE.Vector3) => terrainHeight(hole, { x: p.x, z: -p.z }) - elevation;
    const t = elapsed;
    const reach = smooth((t - 0.5) / 0.6);
    const lift = smooth((t - 1.25) / 0.6);
    const pause = celebrate ? CELEBRATION : 0;
    const cheer = cheerAt(t);
    const beat = Math.max(0, t - 2.3) * Math.PI * 2 * 1.6;
    const pump = 0.5 + 0.5 * Math.sin(beat);
    const hop = Math.max(0, Math.sin(beat)) * 0.09 * cheer;
    const turn = smooth((t - 1.9 - pause) / 0.6);
    const walkTime = THREE.MathUtils.clamp(t - 2.4 - pause, 0, 3.2);
    const speed = 1.25;
    const ramp = 0.35;
    const travelled = speed * (walkTime - ramp / 2 * Math.min(1, walkTime / ramp));
    const walking = smooth(walkTime / ramp) * (1 - smooth((walkTime - (3.2 - ramp)) / ramp));

    const exit = right.clone().addScaledVector(forward, 0.3).normalize();
    const step = celebrate ? 0.35 * smooth((t - 1.9) / 0.6) : 0;
    player.copy(center).addScaledVector(away, standoff + step).addScaledVector(exit, Math.max(0, travelled));
    player.y = ground(player);

    const faceBasket = Math.atan2(away.x, away.z);
    const faceExit = Math.atan2(-exit.x, -exit.z);
    let turnBy = (faceExit - faceBasket) % (Math.PI * 2);
    if (turnBy < 0) turnBy += Math.PI * 2;
    let yaw = faceBasket + turnBy * turn;
    if (celebrate) {
      // Face the camera to celebrate before turning away.
      const view = viewDir();
      const faceCamera = Math.atan2(-view.x, -view.z);
      const toCamera = faceBasket + shortest(faceBasket, faceCamera) * smooth((t - 1.9) / 0.6);
      yaw = toCamera + shortest(faceCamera, faceExit) * turn + Math.sin(beat * 0.5) * 0.12 * cheer;
    }
    const facing = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const side = new THREE.Vector3(-facing.z, 0, facing.x);

    model.group.position.copy(player);
    model.group.rotation.set(0, yaw, 0);
    const phase = Math.max(0, travelled) / 0.62 * Math.PI;
    const bend = raised ? 0 : reach * (1 - lift);
    model.body.position.set(0, -0.03 - 0.06 * bend + Math.abs(Math.cos(phase)) * 0.025 * walking + hop - 0.03 * cheer, 0);
    model.body.quaternion.identity();
    model.torso.rotation.set(-0.32 * bend - 0.05 * walking + 0.06 * cheer, Math.sin(phase) * 0.08 * walking, Math.sin(beat * 0.5) * 0.05 * cheer, "YXZ");
    model.head.rotation.set(-0.25 * bend + 0.12 * cheer + (raised ? 0.35 * reach * (1 - lift) : 0), 0, 0);
    model.group.updateMatrixWorld(true);

    const point = (x: number, f: number, y: number) => {
      const p = player.clone().addScaledVector(side, x).addScaledVector(facing, f);
      p.y = ground(p) + y;
      return p;
    };
    const width = model.arms[1].position.x / 0.27;
    const swing = Math.sin(phase) * walking;
    const feet: [THREE.Vector3, THREE.Vector3] = [
      point(-(0.13 + 0.04 * cheer) * width, swing * 0.24, 0.08 + hop + Math.max(0, Math.cos(phase)) * 0.1 * walking),
      point((0.13 + 0.04 * cheer) * width, -swing * 0.24, 0.08 + hop + Math.max(0, -Math.cos(phase)) * 0.1 * walking),
    ];

    // The disc rests in the basket tray until the player takes it.
    const tray = center.clone().addScaledVector(away, 0.24).addScaledVector(forward, -0.08);
    // Lift the disc up to the rim as the player takes hold of it.
    tray.y = THREE.MathUtils.lerp(0.58, 0.74, smooth((t - 0.9) / 0.35)) * BASKET_SCALE;
    if (raised) {
      // Lift the disc out of the raised basket and let it drop into the player's hand.
      const out = smooth((t - 0.3) / 0.4);
      const drop = smooth((t - 0.7) / 0.55);
      const catchAt = point(0.12, 0.38 * model.height, 0.1 + 1.15 * model.height);
      tray.addScaledVector(away, 0.45 * out);
      tray.y = raised + THREE.MathUtils.lerp(0.58, 0.95, out) * BASKET_SCALE;
      tray.lerp(catchAt.clone().addScaledVector(away, -(0.27 * BASKET_DISC_SCALE + 0.03)), drop);
    }
    const resting = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, -aim, 0, "YXZ"));
    const restHand = raised
      ? point(0.12, 0.38 * model.height, 0.1 + 1.15 * model.height)
      : tray.clone().addScaledVector(away, 0.27 * BASKET_DISC_SCALE + 0.03).setY(tray.y + 0.02);

    const idleHand = point(0.3 * width, 0.04, 0.92 * model.height);
    const carryHand = point(0.3 * width, 0.12 + swing * 0.08, 1.02 * model.height);
    const liftedHand = point(0.22, 0.08, 1.3 * model.height);
    let hand: THREE.Vector3;
    if (t < 1.25) hand = idleHand.lerp(restHand, reach);
    else if (t < 1.9) hand = restHand.clone().lerp(liftedHand, lift);
    else hand = liftedHand.lerp(carryHand, celebrate ? smooth((t - 1.9) / 0.4) : turn);

    const leftHand = point(-0.3 * width, 0.04 - swing * 0.2, 0.92 * model.height);
    if (cheer > 0) {
      // Throw both arms up, keeping them clear of the front of the shirt.
      const shoulder = 0.1 + 1.35 * model.height + hop - 0.03 * cheer;
      const reachOut = 0.27 * width + 0.22 * model.height;
      const lift = shoulder + (0.36 + 0.14 * pump) * model.height;
      hand.lerp(point(reachOut, 0.04, lift), cheer);
      leftHand.lerp(point(-reachOut, 0.04, lift), cheer);
    }
    const actual = rig.holdOut(hand, { feet, footYaw: [0, 0], leftHand, leftLift: 0 });

    // Bring the disc down to a size that suits the player as it is picked up.
    carried = disc;
    const size = BASKET_DISC_SCALE;
    disc.scale.setScalar(size);
    if (t < 1.25) {
      disc.position.copy(tray);
      disc.quaternion.copy(resting);
      gripHand?.hide();
      return;
    }
    // Carry the disc upright beside the leg, with the hand on its top edge.
    const upright = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(facing, side.clone().negate(), UP),
    );
    if (cheer > 0) {
      // Hold the disc overhead, facing the camera.
      const raised = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(side, facing, UP),
      );
      upright.slerp(raised, cheer);
    }
    const held = resting.clone().slerp(upright, smooth((t - 1.6) / 0.8));
    const outward = away.clone().lerp(UP, smooth((t - 1.6) / 0.8)).normalize();
    if (cheer > 0) outward.lerp(UP.clone().negate().addScaledVector(side, -0.7).normalize(), cheer).normalize();
    const normal = UP.clone().applyQuaternion(held);
    outward.addScaledVector(normal, -outward.dot(normal));
    if (outward.lengthSq() < 1e-4) outward.copy(facing);
    outward.normalize();
    disc.quaternion.copy(held);
    disc.position.copy(actual).addScaledVector(outward, -(0.27 * size + 0.03)).addScaledVector(normal, 0.018);
    gripHand?.show(disc, false);
  }

  return {
    update,
    stop,
    active: () => active,
    cheering: () => active && cheerAt(elapsed) > 0,
    camera(desired: THREE.Vector3, look: THREE.Vector3, aspect: number, state: SceneState) {
      if (!atBasket(state, basket)) return false;
      if (!active) begin(state);
      const base = terrainHeight(hole, basket);
      const follow = player.clone().sub(center).setY(0).multiplyScalar(aspect < 1 ? 0.7 : 0.45);
      const focus = center.clone().add(follow);
      const distance = aspect < 1 ? 8.5 : 6.2;
      const eye = focus.clone().addScaledVector(forward, -distance).addScaledVector(right, -0.6);
      const eyeGround = terrainHeight(hole, { x: eye.x, z: -eye.z });
      if (raised) eye.addScaledVector(forward, -raised * 1.2);
      desired.set(eye.x, Math.max(base + 2.4 + raised * 0.5, eyeGround + 1.5), eye.z);
      if (hole?.canopy) desired.y = Math.min(desired.y, Math.max(eyeGround + 1.5, base + hole.canopy.height - 0.45));
      // Look below the basket so the player stays above the results panel.
      look.set(focus.x, base + (aspect < 1 ? -0.6 : 0.35) + raised * 0.45, focus.z);
      if (celebrate) {
        // Move in on the celebrating player so the front of the shirt is visible.
        const close = smooth((elapsed - 1.7) / 0.8) * (1 - smooth((elapsed - (1.9 + CELEBRATION)) / 0.9));
        if (close > 0) {
          const near = player.clone().addScaledVector(viewDir(), aspect < 1 ? 4.2 : 3.6);
          const floor = terrainHeight(hole, { x: near.x, z: -near.z });
          const stand = base + player.y;
          desired.lerp(new THREE.Vector3(near.x, Math.max(stand + 1.7, floor + 1.2), near.z), close);
          look.lerp(new THREE.Vector3(player.x, stand + (aspect < 1 ? 0.2 : 0.55), player.z), close);
        }
      }
      return true;
    },
  };
}
