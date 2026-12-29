import * as THREE from "three";
import { acquireSceneSlot, createHoleSky, createRenderer, createTurfTexture, detectQuality, releaseSceneSlot } from "@smdg/engine";
import { createPuttingCircles } from "./puttingCircles";
import { BASKET_SCALE, basketOf, holeBounds, teeOf, type Hole, type Point } from "@/lib/game/holes";
import { DISCS, type Frame, type Simulation, type ThrowSettings, type Wind } from "@/lib/game/physics";
import { isPutting } from "@/lib/game/puttingFlight";
import { attachAimDrag } from "./aimDrag";
import { attachAngleHover } from "./angleHover";
import { createGameAvatar } from "@/components/avatar/gameAvatar";
import type { Avatar } from "@/lib/game/avatar";
import { createGameDisc } from "./gameDisc";
import { createSponsorAds } from "./sponsorAds";
import { createPreviewAnchor } from "./previewAnchor";
import { createCanopyVisibility } from "./canopyVisibility";
import { createTombstoneCelebration } from "./tombstoneCelebration";
import { createBasketHitEffect } from "./basketHitEffect";
import { createBasketModel } from "./basketModel";
import { addRaisedBasketSupport } from "./raisedBasketModel";
import { basketLift } from "@/lib/game/raisedBasket";
import { createMisfireEffect } from "./misfireEffect";
import { createSceneWeather } from "./sceneWeather";
import { createSceneAmbience } from "./sceneAmbience"; import { createNatureFocus } from "./natureFocus";
import { addMandos } from "./mandoModel";
import { createGlowScene } from "./glowScene";
import { createLightningStrike } from "./lightningStrike"; import { createAnimalHit, withAnimalHit } from "./animalHit";
import { createRemotePlayers } from "./remotePlayers";
import { addTeeAndMarkers } from "./teeAndMarkers";
import { createCameraTilt } from "./cameraTilt";
import { createSceneTrees } from "./sceneTrees";
import { applyTerrain, placeOnTerrain, subdividedCircle } from "./sceneTerrain";
import { hasTerrain, terrainHeight } from "@/lib/game/terrain";

export type CameraMode = "player" | "overview";
export type SceneState = {
  lie: Point;
  aim: number;
  preview: Frame[];
  color: string;
  settings?: ThrowSettings;
  avatar?: Avatar | null;
  camera: CameraMode;
  wind: Wind;
  celebrate?: boolean;
};
export type GameScene = {
  update: (state: SceneState) => void;
  play: (sim: Simulation, color: string, done: () => void) => void;
  onAim: (handler: (aim: number, launch?: number) => void) => void;
  onAngle: (handler: (delta: number) => void) => void;
  onThrow: (handler: (() => void) | null) => void;
  dispose: () => void;
  scene: THREE.Scene;
};

const discSpin = (s: ThrowSettings | undefined, d: number) =>
  (isPutting(d, s, DISCS.find((disc) => disc.id === s?.discId)?.type)
    ? s?.puttingRelease === "spin" ? 100 : s?.puttingStance === "turbo" ? 35 : 50
    : s?.spin ?? 75) / 100;
const RAD = Math.PI / 180;
const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);

export function mountGameScene(canvas: HTMLCanvasElement, hole: Hole): GameScene | null {
  if (!acquireSceneSlot()) return null;
  let renderer: THREE.WebGLRenderer;
  const quality = detectQuality();
  try {
    renderer = createRenderer(canvas, quality);
  } catch (error) {
    releaseSceneSlot();
    throw error;
  }
  const shadows = quality.tier !== "mobile";
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0xb9cddd, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xb9cddd, 180, 650);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1200);
  const sky = createHoleSky();
  sky.mesh.scale.setScalar(3);
  scene.add(sky.mesh);
  scene.add(new THREE.HemisphereLight(0xe0efff, 0x40552d, 1.7));

  const bounds = holeBounds(hole);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cz = (bounds.minZ + bounds.maxZ) / 2;
  const width = bounds.maxX - bounds.minX;
  const length = bounds.maxZ - bounds.minZ;
  const sun = new THREE.DirectionalLight(0xfff0d5, 2.4);
  sun.position.set(cx - 60, 120, -cz + 40);
  sun.target.position.copy(vec(cx, 0, cz));
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const extent = Math.max(width, length) * 0.65;
    Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: 500 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
  }
  scene.add(sun, sun.target);

  const rough = createTurfTexture("rough");
  rough.repeat.set(100, 100);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 1600),
    new THREE.MeshStandardMaterial({ map: rough, color: 0xb5c9a5, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.copy(vec(cx, -0.02, cz));
  ground.receiveShadow = shadows;
  scene.add(ground);

  const fairwayTexture = createTurfTexture("fairway");
  fairwayTexture.repeat.set(1, 1);
  const fairwayMaterial = new THREE.MeshStandardMaterial({ map: fairwayTexture, color: 0xd5e8bd, roughness: 0.95 });
  for (let i = 1; i < hole.path.length; i++) {
    const a = hole.path[i - 1];
    const b = hole.path[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const geometry = new THREE.PlaneGeometry(hole.fairwayWidth, len);
    const uv = geometry.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * hole.fairwayWidth / 8, uv.getY(j) * len / 8);
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geometry, fairwayMaterial);
    mesh.position.copy(vec((a.x + b.x) / 2, 0.01 + i * 0.001, (a.z + b.z) / 2));
    mesh.rotation.y = -Math.atan2(b.x - a.x, b.z - a.z);
    mesh.receiveShadow = shadows;
    scene.add(mesh);
  }
  for (const p of hole.path) {
    const geometry = new THREE.CircleGeometry(hole.fairwayWidth / 2, 32);
    const uv = geometry.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * hole.fairwayWidth / 8, uv.getY(j) * hole.fairwayWidth / 8);
    const mesh = new THREE.Mesh(geometry, fairwayMaterial);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.copy(vec(p.x, 0.008, p.z));
    mesh.receiveShadow = shadows;
    scene.add(mesh);
  }

  applyTerrain(scene, hole, ground, fairwayMaterial);
  const tee = teeOf(hole);
  addTeeAndMarkers(scene, tee, bounds, shadows, hole);
  const waterMaterial = new THREE.MeshStandardMaterial({ color: 0x287fa8, roughness: 0.18, metalness: 0.25, transparent: true, opacity: 0.92 });
  for (const w of hole.water) {
    const geometry = hasTerrain(hole) ? subdividedCircle(1, 10, 48) : new THREE.CircleGeometry(1, 48);
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const u = positions.getX(i) * w.rx;
      const v = positions.getY(i) * w.rz;
      const c = Math.cos(w.rotation);
      const s = Math.sin(w.rotation);
      const x = u * c + v * s;
      const z = -u * s + v * c;
      positions.setXYZ(i, w.x + x, 0.035 + terrainHeight(hole, { x: w.x + x, z: w.z + z }), -(w.z + z));
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, waterMaterial);
    mesh.material.side = THREE.DoubleSide;
    scene.add(mesh);
  }

  const sceneTrees = createSceneTrees(scene, hole, shadows), { bark, leaves, pines, extra } = sceneTrees;

  const canopyVisibility = createCanopyVisibility(scene, hole, leaves, pines, extra);
  const basket = basketOf(hole);
  const basketModel = createBasketModel(shadows, Boolean(hole.raisedBasket));
  const pin = basketModel.group;
  pin.scale.setScalar(BASKET_SCALE);
  pin.position.copy(vec(basket.x, terrainHeight(hole, basket) + basketLift(hole), basket.z));
  scene.add(pin);
  addRaisedBasketSupport(scene, hole, shadows, bark, leaves);

  const beacon = new THREE.Group();
  const beaconMaterial = new THREE.MeshBasicMaterial({ color: 0xffdc45, transparent: true, opacity: 0.85 });
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.65), beaconMaterial);
  diamond.position.y = 4.2;
  beacon.add(diamond);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 2, 8),
    new THREE.MeshBasicMaterial({ color: 0xffdc45, transparent: true, opacity: 0.45 }),
  );
  beam.position.y = 2.9;
  beacon.add(beam);
  beacon.position.copy(pin.position);
  if (hole.raisedBasket?.style === "tree") beacon.position.y += 4.5;
  scene.add(beacon);

  const puttingCircles = createPuttingCircles(scene, canvas, hole);
  const discModel = createGameDisc(shadows);
  const disc = discModel.group;
  scene.add(disc);
  const avatar = createGameAvatar(scene, shadows, disc, basketOf(hole), tee, hole);
  const sponsorAds = createSponsorAds(scene, hole);
  const disposeMandos = addMandos(scene, hole, shadows);

  const lieRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.7, 32),
    new THREE.MeshBasicMaterial({ color: 0xff5c8a, side: THREE.DoubleSide }),
  );
  lieRing.rotation.x = -Math.PI / 2;
  scene.add(lieRing);

  const makeLine = (color: number, opacity: number) => {
    const geometry = new THREE.BufferGeometry();
    const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    const line = new THREE.Line(geometry, material);
    line.frustumCulled = false;
    scene.add(line);
    return line;
  };
  const previewLine = makeLine(0xffffff, 0.85), anchorPreview = createPreviewAnchor(previewLine, disc);
  const trailLine = makeLine(0xffe066, 0.9);
  const landing = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 1, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide }),
  );
  landing.rotation.x = -Math.PI / 2;
  scene.add(landing);

  function setLine(line: THREE.Line, frames: Frame[]) {
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints(frames.map((f) => vec(f.x, Math.max(terrainHeight(hole, f) + 0.08, f.y), f.z)));
    line.visible = frames.length > 1;
  }

  let state: SceneState = {
    lie: tee, aim: 0, preview: [], color: "#ffd23f", camera: "player", wind: { x: 0, z: 0 },
  };
  let animation: { sim: Simulation; elapsed: number; done: () => void } | null = null;
  let disposed = false;
  let frameId = 0;
  let last = performance.now();
  let snap = true;
  const look = new THREE.Vector3();
  const desired = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();

  const weather = createSceneWeather({ scene, hole, sky: sky.mesh, sun, ground: [ground.material, fairwayMaterial], canvas, low: !shadows });
  const ambience = createSceneAmbience(scene, hole, canvas, shadows, avatar, camera);
  const celebration = createTombstoneCelebration(scene, canvas, disc, hole);
  const lightning = withAnimalHit(createLightningStrike(scene, canvas, hole, disc, avatar), createAnimalHit(scene, canvas, hole, disc, ambience.wildlife));
  const remotes = createRemotePlayers(scene, canvas, hole, shadows);
  const basketHitEffect = createBasketHitEffect(canvas);
  const misfireEffect = createMisfireEffect(canvas);
  const cameraTilt = createCameraTilt(canvas, hole, camera);
  const glow = createGlowScene({ scene, hole, sky: sky.mesh, sun, disc, basket: pin, beacon, trail: trailLine, canvas, resetWeather: weather.reapply, flash: weather.flash });
  function placeDisc(f: Frame) {
    disc.position.copy(vec(f.x, f.tombstone ? f.y : Math.max(terrainHeight(hole, f) + 0.08, f.y), f.z));
    disc.rotation.set(f.nose, -f.heading, -f.bank, "YXZ");
  }

  function finish() {
    if (!animation) return;
    const current = animation;
    animation = null;
    celebration.stop();
    basketHitEffect.start(current.sim);
    misfireEffect.finish(current.sim);
    avatar.playback.finish();
    const frames = current.sim.frames;
    placeDisc(frames[frames.length - 1]);
    setLine(trailLine, current.sim.lightning?.target === "player" ? [] : avatar.playback.trail(frames, frames.length - 1, current.sim.dt, true));
    current.done();
  }

  const resize = () => {
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(detectQuality().pixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? 75 : 60;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  let aimHandler: ((aim: number, launch?: number) => void) | null = null;
  const aimDrag = attachAimDrag({
    canvas,
    camera,
    getState: () => state,
    disabled: () => !aimHandler || Boolean(animation) || disposed || avatar.marshal.active(),
    onAim: (aim, launch) => aimHandler?.(aim, launch),
    onTilt: (deltaY, deltaX) => { if (!nature.drag(deltaX ?? 0, deltaY) && !ambience.companions.drag(deltaX ?? 0, deltaY)) cameraTilt.drag(deltaY, state.camera === "overview", deltaX); },
    exploring: () => cameraTilt.exploring() || nature.active() || ambience.companions.focused(),
  });

  const angleHover = attachAngleHover({
    canvas, camera, disc, previewLine, scene, hole, getState: () => state,
    disabled: () => !aimHandler || Boolean(animation) || disposed || avatar.marshal.active() || nature.active(),
    dragging: () => aimDrag.active(),
  });
  const nature = createNatureFocus({ canvas, camera, hole, wildlife: ambience.wildlife, audio: ambience.audio, getState: () => state, claimed: angleHover.claims, blocked: () => !aimHandler || Boolean(animation) || disposed || avatar.marshal.active() || avatar.sandbag.active() });
  function tick(now: number) {
    if (disposed) return;
    if (renderer.getPixelRatio() !== detectQuality().pixelRatio || canvas.width !== Math.floor(Math.max(1, canvas.clientWidth) * detectQuality().pixelRatio) || canvas.height !== Math.floor(Math.max(1, canvas.clientHeight) * detectQuality().pixelRatio)) resize();
    const delta = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    let focus: Frame | null = null;
    const time = now / 1000;
    const updatedAvatar = Boolean(animation);
    let struck = false;
    if (animation && lightning.active()) {
      focus = lightning.update(animation, state, delta, desired, desiredLook, camera.aspect, finish);
      struck = Boolean(focus);
    } else if (animation && celebration.active()) {
      focus = animation.sim.frames[animation.sim.frames.length - 1];
      if (!celebration.update(delta, desired, desiredLook, animation.sim)) { finish(); focus = null; }
    } else if (animation && avatar.playback.advance(animation, state, delta, time)) {
      const { sim } = animation;
      const index = Math.min(Math.floor(animation.elapsed / sim.dt), sim.frames.length - 1);
      if (index >= (lightning.frame(sim) ?? Infinity)) {
        setLine(trailLine, []);
        focus = lightning.update(animation, state, delta, desired, desiredLook, camera.aspect, finish);
        struck = Boolean(focus);
      } else if (index >= sim.frames.length - 1 && !avatar.playback.holdFinish()) {
        if (sim.tombstone) {
          focus = sim.frames[sim.frames.length - 1];
          celebration.start(sim);
          celebration.update(0, desired, desiredLook, sim);
          setLine(trailLine, avatar.playback.trail(sim.frames, sim.frames.length - 1, sim.dt, true));
        } else finish();
      } else {
        focus = sim.frames[index];
        const hit = sim.chainHit;
        if (hit && index >= hit.frame && Math.floor((animation.elapsed - delta * 1.35) / sim.dt) < hit.frame) {
          basketModel.hitChains(hit.heading, hit.lateral, hit.strength);
        }
        avatar.playback.place(placeDisc, focus, sim.frames[0]);
        if (focus.y - terrainHeight(hole, focus) > 0.1) discModel.spin(delta, discSpin(state.settings, Math.hypot(basket.x - state.lie.x, basket.z - state.lie.z)));
        if (index % 3 === 0) setLine(trailLine, avatar.playback.trail(sim.frames, index, sim.dt));
      }
    }

    if (celebration.active() || struck) { /* Close-up camera set by the celebration. */ } else if (state.camera === "overview") {
      const size = Math.max(length, width / Math.max(0.5, camera.aspect));
      desired.copy(vec(cx, size * 1.05 + 15, cz - size * 0.28));
      desiredLook.copy(vec(cx, 0, cz));
    } else if (focus && animation) {
      const a = state.aim * RAD;
      // Follow the original throwing direction to keep the camera stable.
      const fx = Math.sin(a);
      const fz = Math.cos(a);
      if (hasTerrain(hole)) {
        const g = terrainHeight(hole, focus);
        const behind = { x: focus.x - fx * 7, z: focus.z - fz * 7 };
        const ahead = { x: focus.x + fx * 8, z: focus.z + fz * 8 };
        desired.copy(vec(behind.x, Math.max(g + 3.2, focus.y + 2.8, terrainHeight(hole, behind) + 2), behind.z));
        desiredLook.copy(vec(ahead.x, Math.max(g + 1, g + (focus.y - g) * 0.65), ahead.z));
      } else {
        desired.copy(vec(focus.x - fx * 7, Math.max(3.2, focus.y + 2.8), focus.z - fz * 7));
        desiredLook.copy(vec(focus.x + fx * 8, Math.max(1, focus.y * 0.65), focus.z + fz * 8));
      }
    } else if (!animation && avatar.retrieve.camera(desired, desiredLook, camera.aspect, state)) {
      // Frame the player retrieving the disc from the basket.
    } else {
      const a = state.aim * RAD;
      const fx = Math.sin(a);
      const fz = Math.cos(a);
      const remaining = Math.hypot(basket.x - state.lie.x, basket.z - state.lie.z);
      const back = remaining < 15 ? 4.5 : 7;
      const ahead = Math.min(25, Math.max(5, remaining));
      const behind = { x: state.lie.x - fx * back, z: state.lie.z - fz * back };
      const target = { x: state.lie.x + fx * ahead, z: state.lie.z + fz * ahead };
      const cameraHeight = remaining < 15 ? 2.8 : 4;
      const base = terrainHeight(hole, state.lie);
      const height = hole.canopy ? Math.min(cameraHeight, Math.max(1.8, hole.canopy.height - 0.45)) : cameraHeight;
      desired.copy(vec(behind.x, Math.max(base + height, terrainHeight(hole, behind) + 1.5), behind.z));
      desiredLook.copy(vec(target.x, 1.2 + terrainHeight(hole, target), target.z));
    }

    if (hole.canopy && focus && animation && !celebration.active() && !struck && state.camera !== "overview") {
      const behind = { x: desired.x, z: -desired.z };
      desired.y = Math.min(desired.y, Math.max(terrainHeight(hole, behind) + 1.8, terrainHeight(hole, focus) + hole.canopy.height - 0.45));
    }

    cameraTilt.apply(desired, desiredLook, state, focus, celebration.active() || struck, delta, Boolean(animation));
    if (!animation && state.camera !== "overview") avatar.sandbag.camera(desired, desiredLook, camera.aspect, state);
    if (!animation) avatar.marshal.camera(desired, desiredLook, camera.aspect, state);
    if (!animation && state.camera !== "overview" && !cameraTilt.exploring()) remotes.camera(desired, desiredLook); nature.camera(desired, desiredLook); ambience.companions.frame(desired, desiredLook);
    const blend = (cameraTilt.exploring() && !nature.active() && !ambience.companions.focused()) || snap || lightning.cut() ? 1 : aimDrag.aiming() && !animation ? 0 : 1 - Math.exp(-delta * (animation ? 5 : 7));
    camera.position.lerp(desired, blend);
    look.lerp(desiredLook, blend);
    camera.lookAt(look);
    snap = false;
    sky.mesh.position.copy(camera.position);
    diamond.rotation.y += delta * 1.5;

    puttingCircles.render(focus ?? state.lie, state.aim, camera, state.lie, avatar.retrieve.cheering() || avatar.sandbag.active() || avatar.marshal.active() || nature.active() || ambience.companions.focused());
    angleHover.render();
    if (!updatedAvatar) avatar.update(state, Boolean(animation), delta, time);
    if (!animation) anchorPreview(state.aim);
    remotes.update(delta, time, camera);
    sceneTrees.update(delta, state.wind, camera, terrainHeight(hole, focus ?? state.lie));
    canopyVisibility.update(camera, nature.active() || ambience.companions.focused() ? { ...state, camera: "player" } : state, nature.clear() ?? ambience.companions.clear() ?? focus, nature.active() || ambience.companions.focused() ? !(nature.clear() ?? ambience.companions.clear()) : cameraTilt.exploring());
    basketHitEffect.update(delta, camera, animation);
    basketModel.update(delta);
    weather.update(delta, time, camera, state.wind);
    ambience.update(delta, time, state.wind, animation); lightning.follow(animation, state, delta, time);
    glow.update(delta, camera, state, Boolean(animation), avatar.position());
    lightning.tint();
    misfireEffect.update(delta, animation, celebration.active());
    const previewShown = previewLine.visible;
    if (avatar.sandbag.active() || avatar.marshal.active() || nature.active() || ambience.companions.focused() || scene.userData.bagPicking) previewLine.visible = false;
    renderer.render(scene, camera);
    previewLine.visible = previewShown;
    frameId = requestAnimationFrame(tick);
  }
  frameId = requestAnimationFrame(tick);

  return {
    scene,
    update(next) {
      const changedLie = next.lie.x !== state.lie.x || next.lie.z !== state.lie.z;
      state = next;
      placeOnTerrain(lieRing, hole, next.lie, 0.06);
      lieRing.visible = Math.hypot(next.lie.x - basket.x, next.lie.z - basket.z) >= 0.05;
      if (!animation) {
        if (next.settings) discModel.setDisc(next.settings);
        const a = next.aim * RAD;
        disc.position.copy(vec(next.lie.x + Math.sin(a) * 0.5, 1.5 + terrainHeight(hole, next.lie), next.lie.z + Math.cos(a) * 0.5));
        const hand = next.settings?.style === "forehand" ? -1 : 1;
        disc.rotation.set(
          (next.settings?.nose ?? 0) * RAD,
          -a,
          -(next.settings?.hyzer ?? 0) * hand * RAD,
          "YXZ",
        );
        if (changedLie) setLine(trailLine, []);
      }
      const showPreview = !animation && !next.settings?.needsDisc;
      setLine(previewLine, showPreview ? next.preview : []);
      const end = next.preview[next.preview.length - 1];
      landing.visible = Boolean(end && showPreview);
      if (end) placeOnTerrain(landing, hole, end, 0.07);
    },
    play(sim, _color, done) {
      misfireEffect.reset();
      cameraTilt.exitExplore(); nature.close(); ambience.companions.close();
      if (state.settings) discModel.setDisc(state.settings);
      previewLine.visible = false;
      landing.visible = false;
      setLine(trailLine, []);
      animation = { sim, elapsed: 0, done };
      avatar.playback.start(state);
      remotes.play(state, sim);
    },
    onAim(handler) {
      aimHandler = handler;
    },
    onAngle(handler) { angleHover.onChange(handler); },
    onThrow: angleHover.onThrow,
    dispose() {
      if (disposed) return;
      disposed = true;
      aimDrag.dispose();
      angleHover.dispose(); nature.dispose();
      puttingCircles.dispose();
      celebration.dispose();
      lightning.dispose();
      remotes.dispose();
      weather.dispose();
      ambience.dispose();
      basketHitEffect.dispose();
      misfireEffect.dispose();
      cameraTilt.dispose();
      animation = null;
      cancelAnimationFrame(frameId);
      observer.disconnect();
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) geometries.add(mesh.geometry);
        if (mesh.material) {
          for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(m);
        }
        if ((node as THREE.InstancedMesh).isInstancedMesh) (node as THREE.InstancedMesh).dispose();
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      sponsorAds.dispose();
      disposeMandos();
      glow.dispose();
      discModel.dispose();
      basketModel.dispose();
      avatar.dispose();
      rough.dispose();
      fairwayTexture.dispose();
      bark.dispose(); sceneTrees.dispose();
      sun.shadow.dispose(); renderer.dispose();
      releaseSceneSlot();
    },
  };
}
