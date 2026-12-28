import * as THREE from "three";
import type { SceneState } from "@/components/game/gameScene";
import { DEFAULT_AVATAR } from "@/lib/game/avatar";
import { basketOf, inWater, type Hole } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";
import { createAvatarModel, type AvatarModel } from "./avatarModel";
import { createThrowRig } from "./throwAnimation";
import { MARSHAL_DURATION } from "@/lib/game/marshal";

type Rig = ReturnType<typeof createThrowRig>;
const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
const shortest = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const yawOf = (dir: THREE.Vector3) => Math.atan2(-dir.x, -dir.z);

export function createMarshalAnimation(scene: THREE.Scene, shadows: boolean, hole?: Hole) {
  let elapsed = -1;
  let marshal: AvatarModel | null = null;
  let marshalRig: Rig | null = null;
  let card: THREE.Mesh | null = null;
  let hidden: THREE.Object3D | null = null;
  let startYaw = 0;
  let started = false;
  const home = new THREE.Vector3();
  const toward = new THREE.Vector3();
  const view = new THREE.Vector3();
  const focus = new THREE.Vector3();

  function ensure() {
    if (marshal) return;
    marshal = createAvatarModel({
      ...DEFAULT_AVATAR, skin: "#e8b894", hair: "#9a9a9a", facialHair: "mustache", shirt: "#ff8a1f",
      shirtStyle: "polo", pants: "#3a3f47", shoes: "#1d1d1d", hat: "cap", hatColor: "#111827",
      glasses: true, lower: "pants", build: "broad", width: 1.12, height: 71,
      shirtName: "MARSHAL", shirtSponsor: "Course Official",
    }, shadows);
    marshal.group.name = "marshal";
    marshal.heldDisc.visible = false;
    marshalRig = createThrowRig(marshal, shadows);
    card = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.015), new THREE.MeshStandardMaterial({ color: "#ffd21f", emissive: "#5a4500" }));
    card.position.set(0, -0.14, 0);
    marshalRig.rightHand.add(card);
    scene.add(marshal.group);
  }

  function stop() {
    elapsed = -1;
    started = false;
    if (marshal) marshal.group.visible = false;
    if (hidden) hidden.visible = true;
    hidden = null;
  }

  function layout(state: SceneState, bag: THREE.Object3D | undefined) {
    const a = state.aim * Math.PI / 180;
    const forward = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
    const right = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const basket = hole ? basketOf(hole) : null;
    const score = (dir: THREE.Vector3) => {
      let s = 0;
      for (const d of [1.5, 3, 5]) {
        const p = home.clone().addScaledVector(dir, d);
        const g = { x: p.x, z: -p.z };
        if (bag && Math.hypot(p.x - bag.position.x, p.z - bag.position.z) < 1.3) s += 5;
        if (basket && Math.hypot(g.x - basket.x, g.z - basket.z) < 2.2) s += 5;
        if (hole?.water.some((w) => inWater(g, w, 0.5))) s += 8;
        if (hole?.trees.some((t) => Math.hypot(g.x - t.x, g.z - t.z) < 1.2)) s += 3;
        if (hole) s += Math.abs(terrainHeight(hole, g) - terrainHeight(hole, state.lie));
      }
      return s;
    };
    const options = [right.clone(), right.clone().negate(), forward.clone(), forward.clone().negate()];
    toward.copy(options.reduce((best, d) => score(d) < score(best) ? d : best));
    view.set(-toward.z, 0, toward.x);
    if (view.dot(forward) > 0) view.negate();
  }

  function pose(model: AvatarModel, rig: Rig, at: THREE.Vector3, yaw: number, ground: (p: THREE.Vector3) => number, o: {
    walk: number; phase: number; lean: number; head: number; twist?: number;
    right?: [number, number, number]; left?: [number, number, number]; mix?: number; elbows?: boolean;
  }) {
    const facing = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const side = new THREE.Vector3(-facing.z, 0, facing.x);
    const base = at.clone().setY(ground(at));
    model.group.position.copy(base);
    model.group.rotation.set(0, yaw, 0);
    model.body.position.set(0, -0.03 + Math.abs(Math.cos(o.phase)) * 0.025 * o.walk, 0);
    model.body.quaternion.identity();
    model.torso.rotation.set(-o.lean - 0.05 * o.walk, (o.twist ?? 0) + Math.sin(o.phase) * 0.08 * o.walk, 0, "YXZ");
    model.head.rotation.set(o.head, 0, 0);
    model.group.updateMatrixWorld(true);
    const point = (x: number, f: number, y: number) => {
      const p = base.clone().addScaledVector(side, x).addScaledVector(facing, f);
      p.y = ground(p) + y;
      return p;
    };
    const width = model.arms[1].position.x / 0.27;
    const h = model.height;
    const swing = Math.sin(o.phase) * o.walk;
    const feet: [THREE.Vector3, THREE.Vector3] = [
      point(-0.14 * width, swing * 0.26, 0.08 + Math.max(0, Math.cos(o.phase)) * 0.1 * o.walk),
      point(0.14 * width, -swing * 0.26, 0.08 + Math.max(0, -Math.cos(o.phase)) * 0.1 * o.walk),
    ];
    const right = point(0.3 * width, 0.04 + swing * 0.2, 0.92 * h);
    const left = point(-0.3 * width, 0.04 - swing * 0.2, 0.92 * h);
    if (o.right) right.lerp(point(o.right[0], o.right[1], o.right[2] * h), o.mix ?? 1);
    if (o.left) left.lerp(point(o.left[0], o.left[1], o.left[2] * h), o.mix ?? 1);
    const flare = o.elbows ? {
      elbow: side.clone().addScaledVector(facing, -0.4).setY(-0.12),
      leftElbow: side.clone().negate().addScaledVector(facing, -0.4).setY(-0.12),
    } : {};
    rig.holdOut(right, { feet, footYaw: [0, 0], leftHand: left, leftLift: 0, ...flare });
  }

  return {
    start() {
      ensure();
      elapsed = 0;
      started = false;
    },
    remember(model: AvatarModel) {
      if (elapsed < 0 || started) return;
      home.copy(model.group.position).setY(0);
      startYaw = model.group.rotation.y;
    },
    active: () => elapsed >= 0,
    elapsed: () => elapsed,
    stop,
    update(model: AvatarModel, rig: Rig, state: SceneState, disc: THREE.Object3D, bag: THREE.Object3D | undefined, delta: number) {
      if (elapsed < 0 || !marshal || !marshalRig || !card) return false;
      if (!started) { layout(state, bag); started = true; }
      elapsed += delta;
      if (elapsed >= MARSHAL_DURATION) { stop(); return false; }
      const t = elapsed;
      const elevation = terrainHeight(hole, state.lie);
      const ground = (p: THREE.Vector3) => terrainHeight(hole, { x: p.x, z: -p.z }) - elevation;

      const arrive = smooth(t / 1.8);
      const approach = smooth((t - 2.6) / 1.2);
      const stare = smooth((t - 3.5) / 0.45) * (1 - smooth((t - 6.5) / 0.35));
      const back = smooth((t - 6.9) / 1.3);
      const leave = smooth((t - 7.0) / 1.8);

      const marshalDist = 7 - 4.35 * arrive - 0.12 * stare + 4.5 * leave;
      const marshalAt = home.clone().addScaledVector(toward, marshalDist);
      const facePlayer = yawOf(toward.clone().negate());
      const marshalYaw = facePlayer + Math.PI * smooth((t - 6.8) / 0.4);
      const marshalWalk = (1 - smooth((t - 1.5) / 0.3)) + smooth((t - 7.0) / 0.3);
      const showCard = smooth((t - 1.6) / 0.4) * (1 - smooth((t - 3.3) / 0.35));
      marshal.group.visible = t < 8.8;
      card.visible = t < 3.55;
      pose(marshal, marshalRig, marshalAt, marshalYaw, ground, {
        walk: marshalWalk, phase: t * 8, lean: 0.1 * stare, head: 0.03 * stare,
        right: stare > 0.01 ? [-0.12, -0.2, 1.1] : [0.3, 0.3, 1.75],
        left: stare > 0.01 ? [0.12, -0.2, 1.06] : undefined,
        mix: stare > 0.01 ? stare : showCard,
        elbows: stare > 0.2,
      });
      marshal.group.position.y += elevation;
      marshal.group.updateMatrixWorld(true);

      const playerDist = 2.02 * approach * (1 - back);
      const playerAt = home.clone().addScaledVector(toward, playerDist);
      const faceMarshal = yawOf(toward);
      let yaw = startYaw + shortest(startYaw, faceMarshal) * smooth((t - 1.2) / 0.6);
      const turnBack = smooth((t - 6.7) / 0.4);
      yaw += Math.PI * turnBack;
      yaw += shortest(yaw, startYaw) * smooth((t - 8.1) / 0.5);
      const playerWalk = (smooth((t - 2.6) / 0.2) * (1 - smooth((t - 3.6) / 0.2))) + (smooth((t - 6.9) / 0.2) * (1 - smooth((t - 8.0) / 0.2)));
      pose(model, rig, playerAt, yaw, ground, {
        walk: playerWalk, phase: t * 10, lean: 0.16 * stare, head: 0.04 * stare,
        right: [-0.12, -0.2, 1.1],
        left: [0.12, -0.2, 1.06],
        mix: stare,
        elbows: stare > 0.2,
      });

      if (!state.settings?.needsDisc) {
        hidden = disc;
        disc.visible = false;
      }
      focus.copy(home).addScaledVector(toward, 1.2 + 1.2 * approach * (1 - back));
      focus.y = ground(focus) + elevation + 1.1;
      return true;
    },
    camera(desired: THREE.Vector3, look: THREE.Vector3, aspect: number, state: SceneState) {
      if (elapsed < 0 || !started) return false;
      const close = smooth(elapsed / 0.6) * (1 - smooth((elapsed - MARSHAL_DURATION + 0.8) / 0.8));
      const eye = focus.clone().addScaledVector(view, aspect < 1 ? 4.8 : 4.6);
      const floor = terrainHeight(hole, { x: eye.x, z: -eye.z });
      eye.y = Math.max(focus.y + 0.6, floor + 1.2);
      if (hole?.canopy) eye.y = Math.min(eye.y, Math.max(floor + 1.2, terrainHeight(hole, state.lie) + hole.canopy.height - 0.45));
      desired.lerp(eye, close);
      look.lerp(focus.clone().add(new THREE.Vector3(0, aspect < 1 ? -0.6 : -0.2, 0)), close);
      return true;
    },
    dispose() {
      stop();
      if (marshal) { scene.remove(marshal.group); marshal.dispose(); }
      (card?.material as THREE.Material | undefined)?.dispose();
      marshal = null;
    },
  };
}
