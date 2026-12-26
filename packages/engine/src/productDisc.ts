import * as THREE from "three";
import {
  STAMP_HEIGHT,
  STAMP_RADIUS,
  createDiscGeometry,
  createPlateMaterial,
  createRimGeometry,
  createRimMaterial,
  createStampTexture,
} from "@smdg/disc";
import { createProductCamera } from "./cameras";
import { acquireSceneSlot, releaseSceneSlot } from "./context";
import { addStudioLights } from "./lights";
import { detectQuality } from "./quality";
import { createRenderer } from "./renderer";

export type ProductDiscHandle = {
  dispose: () => void;
};

export function mountProductDisc(canvas: HTMLCanvasElement): ProductDiscHandle | null {
  if (!acquireSceneSlot()) return null;

  const quality = detectQuality();
  const renderer = createRenderer(canvas, quality);
  const scene = new THREE.Scene();
  const camera = createProductCamera();

  const tilt = new THREE.Group();
  tilt.rotation.x = 0.62;
  const disc = new THREE.Group();
  tilt.add(disc);

  const plateMaterial = createPlateMaterial("champion");
  const rimMaterial = createRimMaterial("champion");
  const plate = new THREE.Mesh(createDiscGeometry(quality.latheSegments), plateMaterial);
  const rim = new THREE.Mesh(createRimGeometry(quality.latheSegments), rimMaterial);
  rim.scale.setScalar(1.002);
  disc.add(plate, rim);

  let stampTexture = createStampTexture();
  const stampMaterial = new THREE.MeshBasicMaterial({
    map: stampTexture,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  const stamp = new THREE.Mesh(new THREE.CircleGeometry(STAMP_RADIUS, 96), stampMaterial);
  stamp.rotation.x = -Math.PI / 2;
  stamp.position.y = STAMP_HEIGHT;
  disc.add(stamp);
  scene.add(tilt);
  addStudioLights(scene);

  let disposed = false;
  void document.fonts.ready.then(() => {
    if (disposed) return;
    stampTexture.dispose();
    stampTexture = createStampTexture();
    stampMaterial.map = stampTexture;
    stampMaterial.needsUpdate = true;
  });

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let frame = 0;
  let last = performance.now();
  let visible = true;

  const resize = () => {
    const width = Math.max(canvas.clientWidth, 1);
    const height = Math.max(canvas.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  const tick = (now: number) => {
    const delta = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (visible && !reduceMotion) disc.rotation.y += delta * 1.15;
    if (visible) renderer.render(scene, camera);
    frame = window.requestAnimationFrame(tick);
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
  });
  visibility.observe(canvas);

  resize();
  frame = window.requestAnimationFrame(tick);

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      window.cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibility.disconnect();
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
