import * as THREE from "three";
import type { SceneState } from "@/components/game/gameScene";
import { DEFAULT_AVATAR } from "@/lib/game/avatar";
import { basketOf, inWater, type Hole } from "@/lib/game/holes";
import { marshalLine, type MarshalHud, type MarshalPhase } from "@/lib/game/marshal";
import { terrainHeight } from "@/lib/game/terrain";
import { createAvatarModel, type AvatarModel } from "./avatarModel";
import { createFight, fightAct, fightHold, fightPose, fightTick, START } from "./marshalFight";
import { poseMarshal } from "./marshalPose";
import { createThrowRig } from "./throwAnimation";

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
  let flip = false;
  let phase: MarshalPhase = "intro";
  let branch = 0;
  let note = "";
  let cleared = false;
  let finish = "";
  let fight = createFight();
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
    phase = "intro";
    if (marshal) { marshal.group.visible = false; marshal.group.scale.setScalar(1); }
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
    flip = view.dot(forward) > 0;
    if (flip) view.negate();
  }

  function hud(): MarshalHud {
    return {
      phase, line: marshalLine(phase, note), you: fight.you.hp, foe: fight.foe.hp, cleared, flip,
    };
  }

  return {
    start() {
      ensure();
      elapsed = 0;
      started = false;
      phase = "intro";
      branch = 0;
      note = "";
      cleared = false;
      finish = "";
      fight = createFight();
      if (marshal) marshal.group.scale.setScalar(1);
    },
    remember(model: AvatarModel) {
      if (elapsed < 0 || started) return;
      home.copy(model.group.position).setY(0);
      startYaw = model.group.rotation.y;
    },
    active: () => elapsed >= 0,
    elapsed: () => elapsed,
    hud,
    hits: () => fight.hits,
    act(action: string) {
      if (elapsed < 0) return;
      if (phase === "choose" && (action === "accept" || action === "stare" || action === "fight" || action === "kiss")) {
        phase = action;
        branch = 0;
        note = "";
        if (action === "fight") fight = createFight();
        return;
      }
      if (phase === "fight") {
        const hold = /^(back|forward|down|block)-(down|up)$/.exec(action);
        if (hold) fightHold(fight, hold[1], hold[2] === "down");
        else fightAct(fight, action);
        return;
      }
      if (phase === "finishPick" && (action === "slam" || action === "tiny" || action === "pose" || action === "leave")) {
        finish = action;
        phase = action === "leave" ? "leave" : "finish";
        branch = 0;
        note = action === "slam" ? "Chain Slam!" : action === "tiny" ? "Pocket Putter!" : action === "pose" ? "Victory Pose!" : "";
      }
    },
    stop,
    update(model: AvatarModel, rig: Rig, state: SceneState, disc: THREE.Object3D, bag: THREE.Object3D | undefined, delta: number) {
      if (elapsed < 0 || !marshal || !marshalRig || !card) return false;
      if (!started) { layout(state, bag); started = true; }
      elapsed += delta;
      branch += delta;
      const t = elapsed;
      const elevation = terrainHeight(hole, state.lie);
      const ground = (p: THREE.Vector3) => terrainHeight(hole, { x: p.x, z: -p.z }) - elevation;

      if (phase === "intro" && t >= 3.5) { phase = "choose"; branch = 0; }
      if (phase === "fight") {
        fightTick(fight, delta);
        note = fight.note;
        if (fight.over === "win") { phase = "finishPick"; cleared = true; branch = 0; note = ""; }
        if (fight.over === "lose") { phase = "lose"; branch = 0; }
      }
      if (phase === "accept" && branch > 1.3) { phase = "leave"; branch = 0; }
      if (phase === "stare" && branch > 3.4) { phase = "leave"; branch = 0; }
      if (phase === "kiss" && branch > 3.2) { phase = "leave"; branch = 0; }
      if (phase === "lose" && branch > 2.2) { phase = "leave"; branch = 0; }
      if (phase === "finish" && branch > 2.4) { phase = "leave"; branch = 0; }
      if (phase === "leave" && branch > 1.8) { stop(); return false; }

      const arrive = smooth(Math.min(t, 1.8) / 1.8);
      const approach = smooth((Math.min(t, 3.4) - 2.2) / 1.1);
      const leave = phase === "leave" ? smooth(branch / 1.6) : 0;
      const stare = phase === "stare" ? smooth(branch / 0.45) * (1 - smooth((branch - 2.6) / 0.4)) : 0;
      const kiss = phase === "kiss" ? smooth(branch / 0.5) * (1 - smooth((branch - 1.6) / 0.45)) : 0;
      const squared = phase === "fight" || phase === "finishPick" || phase === "finish" || phase === "lose" ? 1 : 0;
      const stepIn = Math.max(stare, kiss, squared);

      let marshalDist = 7 - 3.55 * arrive - 0.72 * stare - 0.80 * kiss - 0.18 * squared + 4.2 * leave;
      let playerDist = (1.35 * approach + 0.78 * stare + 0.82 * kiss + 0.22 * squared) * (1 - leave);
      if (phase === "fight" || phase === "lose") {
        marshalDist += fight.foe.x - START / 2;
        playerDist += fight.you.x + START / 2;
      }
      if (phase === "finish" && finish === "slam") marshalDist += 0.15 * smooth(branch / 0.4);
      const marshalAt = home.clone().addScaledVector(toward, marshalDist);
      const facePlayer = yawOf(toward.clone().negate());
      const marshalYaw = facePlayer + Math.PI * leave;
      const marshalWalk = (t < 1.7 && phase === "intro" ? 1 : 0) + (phase === "leave" ? 1 : 0);
      const showCard = phase === "intro" ? smooth((t - 1.5) / 0.35) : 0;
      marshal.group.visible = !(phase === "leave" && branch > 1.7);
      card.visible = showCard > 0.2 && phase === "intro";
      marshal.group.scale.setScalar(phase === "finish" && finish === "tiny" ? 1 - 0.55 * smooth(branch / 0.5) : 1);

      const foePose = phase === "fight" || phase === "lose" ? fightPose(fight.foe, -1) : null;
      const slam = phase === "finish" && finish === "slam" ? smooth(branch / 0.45) : 0;
      const tiny = phase === "finish" && finish === "tiny" ? 1 : 0;
      poseMarshal(marshal, marshalRig, marshalAt, marshalYaw, ground, foePose ? {
        phase: t * 9, ...foePose,
      } : {
        walk: marshalWalk, phase: t * 8,
        lean: 0.02 * stare + 0.24 * kiss - 0.8 * slam,
        head: 0.04 * stare + 0.16 * kiss + 0.4 * slam,
        drop: 0.7 * slam,
        right: stare > 0.01 ? [-0.12, -0.2, 1.1] : kiss > 0.2 ? [0.22, 0.18, 1.15] : showCard ? [0.3, 0.3, 1.75] : tiny ? [0.2, 0.15, 0.7] : undefined,
        left: stare > 0.01 ? [0.12, -0.2, 1.06] : kiss > 0.2 ? [-0.18, 0.12, 1.05] : undefined,
        mix: Math.max(stare, kiss, showCard, tiny),
        elbows: stare > 0.2,
      });
      marshal.group.position.y += elevation;
      marshal.group.updateMatrixWorld(true);

      const playerAt = home.clone().addScaledVector(toward, playerDist);
      const faceMarshal = yawOf(toward);
      let yaw = startYaw + shortest(startYaw, faceMarshal) * smooth((t - 1.1) / 0.55);
      yaw += shortest(yaw, startYaw) * leave;
      const playerWalk = (phase === "intro" && t > 2.2 && t < 3.35 ? 1 : 0) + (phase === "leave" ? 1 - leave : 0);
      const youPose = phase === "fight" || phase === "lose" ? fightPose(fight.you, 1) : null;
      const poseWin = phase === "finish" && finish === "pose" ? 1 : 0;
      const swingSlam = phase === "finish" && finish === "slam" ? Math.sin(Math.min(1, branch / 0.55) * Math.PI) : 0;
      poseMarshal(model, rig, playerAt, yaw, ground, youPose ? {
        phase: t * 11, ...youPose,
      } : {
        walk: playerWalk, phase: t * 10,
        lean: 0.03 * stare + 0.28 * kiss + 0.2 * swingSlam,
        head: 0.04 * stare + 0.18 * kiss,
        twist: 0.5 * swingSlam,
        right: stare > 0.01 ? [-0.12, -0.2, 1.1] : kiss > 0.2 ? [0.16, 0.22, 1.2] : poseWin ? [0.28, 0.05, 1.7] : swingSlam ? [0.1, 0.2 + 0.5 * swingSlam, 1.35] : undefined,
        left: stare > 0.01 ? [0.12, -0.2, 1.06] : kiss > 0.2 ? [-0.2, 0.1, 1.05] : poseWin ? [-0.28, 0.05, 1.7] : undefined,
        mix: Math.max(stare, kiss, poseWin, swingSlam),
        elbows: stare > 0.2,
      });

      if (!state.settings?.needsDisc) {
        hidden = disc;
        disc.visible = false;
      }
      focus.copy(home).addScaledVector(toward, (marshalDist + playerDist) * 0.5);
      focus.y = ground(focus) + elevation + 1.05;
      return true;
    },
    camera(desired: THREE.Vector3, look: THREE.Vector3, aspect: number, state: SceneState) {
      if (elapsed < 0 || !started) return false;
      const close = smooth(elapsed / 0.6) * (phase === "leave" ? 1 - smooth(branch / 0.8) : 1);
      const fightCam = phase === "fight" || phase === "finishPick" || phase === "finish" || phase === "lose";
      const dist = fightCam ? (aspect < 1 ? 6.2 : 5.6) : (aspect < 1 ? 5.1 : 4.9);
      const eye = focus.clone().addScaledVector(view, dist);
      const floor = terrainHeight(hole, { x: eye.x, z: -eye.z });
      eye.y = Math.max(focus.y + (fightCam ? 0.35 : 0.55), floor + 1.2);
      if (hole?.canopy) eye.y = Math.min(eye.y, Math.max(floor + 1.2, terrainHeight(hole, state.lie) + hole.canopy.height - 0.45));
      desired.lerp(eye, close);
      look.lerp(focus.clone().add(new THREE.Vector3(0, fightCam ? -0.12 : aspect < 1 ? -0.45 : -0.15, 0)), close);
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
