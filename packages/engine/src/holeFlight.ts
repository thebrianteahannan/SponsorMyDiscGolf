import * as THREE from "three";
import {
  DISC_RADIUS,
  STAMP_HEIGHT,
  STAMP_RADIUS,
  createDiscGeometry,
  createPlateMaterial,
  createRimGeometry,
  createRimMaterial,
  createStampTexture,
} from "@smdg/disc";
import { acquireSceneSlot, releaseSceneSlot } from "./context";
import { BASKET_SCALE, BASKET_X, BASKET_Z, createHoleCourse } from "./holeCourse";
import { createHoleSky } from "./holeSky";
import { detectQuality } from "./quality";
import { createRenderer } from "./renderer";

export type HoleFlightHandle = {
  dispose: () => void;
};

const START_SECONDS = 0.5;
const FLIGHT_SECONDS = 5.5;
const DROP_SECONDS = 0.55;
const HOLD_SECONDS = 1.8;
const CYCLE_SECONDS = START_SECONDS + FLIGHT_SECONDS + DROP_SECONDS + HOLD_SECONDS;
const DISC_SCALE = (0.11 * BASKET_SCALE) / DISC_RADIUS;
const LANDING_X = BASKET_X - 0.12 * BASKET_SCALE;
const LANDING_Z = BASKET_Z - 0.115 * BASKET_SCALE;

function flightCurve() {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.7, 0.2),
    new THREE.Vector3(0.8, 6.4, 14),
    new THREE.Vector3(2.4, 9.4, 28),
    new THREE.Vector3(1.1, 8.2, 42),
    new THREE.Vector3(-0.6, 6.2, 54),
    new THREE.Vector3(LANDING_X, 0.98 * BASKET_SCALE, LANDING_Z),
  ]);
}

export function mountHoleFlight(canvas: HTMLCanvasElement): HoleFlightHandle | null {
  if (!acquireSceneSlot()) return null;

  const quality = detectQuality();
  const shadows = quality.tier !== "mobile";
  const renderer = createRenderer(canvas, quality);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x9eb6c8, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xb9cddd, 0.0018);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 600);
  const sky = createHoleSky();
  scene.add(sky.mesh);
  const course = createHoleCourse(quality.tier === "mobile" ? 8 : 16, shadows);
  scene.add(course.group);

  scene.add(new THREE.HemisphereLight(0xd0e0f2, 0x3a4a30, 0.85));
  const sun = new THREE.DirectionalLight(0xffe3bd, 1.9);
  sun.position.set(-18, 28, 10);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 200;
    sun.shadow.camera.left = -55;
    sun.shadow.camera.right = 55;
    sun.shadow.camera.top = 55;
    sun.shadow.camera.bottom = -55;
    sun.shadow.bias = -0.0004;
  }
  sun.target.position.set(0, 0, 32);
  sun.position.set(-42, 55, 12);
  scene.add(sun);
  scene.add(sun.target);

  const disc = new THREE.Group();
  const spinner = new THREE.Group();
  disc.scale.setScalar(DISC_SCALE);
  disc.add(spinner);
  const plateMaterial = createPlateMaterial("champion");
  const rimMaterial = createRimMaterial("champion");
  const plate = new THREE.Mesh(createDiscGeometry(quality.latheSegments), plateMaterial);
  const rim = new THREE.Mesh(createRimGeometry(quality.latheSegments), rimMaterial);
  rim.scale.setScalar(1.002);
  plate.castShadow = shadows;
  rim.castShadow = shadows;
  spinner.add(plate, rim);

  let stampTexture = createStampTexture();
  const stampMaterial = new THREE.MeshBasicMaterial({
    map: stampTexture,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const stamp = new THREE.Mesh(new THREE.CircleGeometry(STAMP_RADIUS, 64), stampMaterial);
  stamp.rotation.x = -Math.PI / 2;
  stamp.scale.x = 1;
  stamp.position.y = STAMP_HEIGHT;
  spinner.add(stamp);
  scene.add(disc);

  let disposed = false;
  void document.fonts.ready.then(() => {
    if (disposed) return;
    stampTexture.dispose();
    stampTexture = createStampTexture();
    stampMaterial.map = stampTexture;
    stampMaterial.needsUpdate = true;
  });

  const curve = flightCurve();
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cameraGoal = new THREE.Vector3();
  const lookGoal = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const finishLook = new THREE.Vector3(BASKET_X, 0.68 * BASKET_SCALE, BASKET_Z);
  const finishCamera = new THREE.Vector3(BASKET_X + 3.4, 12.5, BASKET_Z - 12);
  const wideCamera = new THREE.Vector3();
  const wideLook = new THREE.Vector3(0, 0, 27);
  let baseFov = 48;
  const impact = curve.getPoint(1);
  const resting = new THREE.Vector3(
    LANDING_X,
    0.54 * BASKET_SCALE + 0.64 * 1.002 * DISC_SCALE,
    LANDING_Z,
  );
  let elapsed = reduceMotion ? START_SECONDS + FLIGHT_SECONDS * 0.46 : 0;
  let frame = 0;
  let last = performance.now();
  let visible = true;
  let spin = 0;

  const placeDisc = () => {
    const flight = THREE.MathUtils.clamp((elapsed - START_SECONDS) / FLIGHT_SECONDS, 0, 1);
    const drop = THREE.MathUtils.clamp((elapsed - START_SECONDS - FLIGHT_SECONDS) / DROP_SECONDS, 0, 1);
    disc.position.copy(curve.getPoint(flight));
    curve.getTangent(flight, tangent);
    disc.rotation.order = "YXZ";
    disc.rotation.y = Math.atan2(tangent.x, tangent.z);
    disc.rotation.x = -0.16 - tangent.y * 0.12;
    disc.rotation.z = -0.1 + Math.sin(flight * Math.PI) * 0.05;
    if (drop > 0) {
      disc.position.lerpVectors(impact, resting, drop * drop);
      const level = THREE.MathUtils.smoothstep(drop, 0, 0.85);
      disc.rotation.x = THREE.MathUtils.lerp(disc.rotation.x, 0, level);
      disc.rotation.z = THREE.MathUtils.lerp(disc.rotation.z, 0, level);
    }
    spinner.rotation.y = spin;
  };

  const follow = () => {
    const flight = THREE.MathUtils.clamp((elapsed - START_SECONDS) / FLIGHT_SECONDS, 0, 1);
    const intro = THREE.MathUtils.clamp(elapsed / START_SECONDS, 0, 1);
    cameraGoal.set(1.5 - intro * 0.2, 4.5, -5.8 + intro * 0.4);
    lookGoal.set(0, 1.5, 8);

    const reveal = THREE.MathUtils.smoothstep(flight, 0.02, 0.45);
    const sweep = THREE.MathUtils.smoothstep(flight, 0.2, 0.6);
    wideCamera.set(3 - sweep * 6, 26, -17 + sweep * 1.5);
    cameraGoal.lerp(wideCamera, reveal);
    lookGoal.lerp(wideLook, reveal);

    const finish = THREE.MathUtils.smoothstep(flight, 0.57, 0.94);
    cameraGoal.lerp(finishCamera, finish);
    lookGoal.lerp(finishLook, finish);

    const settle = THREE.MathUtils.smoothstep(
      elapsed,
      START_SECONDS + FLIGHT_SECONDS,
      CYCLE_SECONDS,
    );
    const closeUp = 1 - THREE.MathUtils.smoothstep(flight, 0.03, 0.45);
    const cameraOffset = disc.position.clone().sub(cameraGoal).multiplyScalar(closeUp * (1 - DISC_SCALE / 0.095));
    cameraGoal.add(cameraOffset);
    lookGoal.add(cameraOffset);

    cameraGoal.x -= settle * 1.2;
    cameraGoal.y += settle * 0.3;
    cameraGoal.z += settle * 0.8;

    baseFov = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(48, 55, reveal),
      40,
      finish,
    );
    updateFov();
    camera.position.copy(cameraGoal);
    camera.lookAt(lookGoal);
    sky.mesh.position.copy(camera.position);
  };

  const updateFov = () => {
    const base = Math.tan(THREE.MathUtils.degToRad(baseFov / 2));
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(base * Math.max(1, 1.5 / camera.aspect)));
    camera.updateProjectionMatrix();
  };

  const resize = () => {
    const width = Math.max(canvas.clientWidth, 1);
    const height = Math.max(canvas.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    updateFov();
  };

  const tick = (now: number) => {
    const delta = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (visible) {
      if (!reduceMotion) {
        elapsed += delta;
        if (elapsed >= CYCLE_SECONDS) {
          elapsed = 0;
          spin = 0;
        }
        const drop = THREE.MathUtils.clamp((elapsed - START_SECONDS - FLIGHT_SECONDS) / DROP_SECONDS, 0, 1);
        spin += delta * 16 * (1 - drop);
      }
      placeDisc();
      follow();
      renderer.render(scene, camera);
    }
    frame = window.requestAnimationFrame(tick);
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
  });
  visibility.observe(canvas);

  placeDisc();
  follow();
  resize();
  renderer.render(scene, camera);
  frame = window.requestAnimationFrame(tick);

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      window.cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibility.disconnect();
      course.dispose();
      sky.dispose();
      stampTexture.dispose();
      plate.geometry.dispose();
      rim.geometry.dispose();
      stamp.geometry.dispose();
      plateMaterial.dispose();
      rimMaterial.dispose();
      stampMaterial.dispose();
      renderer.dispose();
      releaseSceneSlot();
    },
  };
}
