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
import { createProductCamera } from "./cameras";
import { acquireSceneSlot, releaseSceneSlot } from "./context";
import { addStudioLights } from "./lights";
import { detectQuality } from "./quality";
import { createRenderer } from "./renderer";

export type ProductDiscDye = {
  canvas: HTMLCanvasElement;
  base: string;
  speed: number;
  direction: 1 | -1;
  showStamp: boolean;
  animate?: boolean;
};

export type ProductDiscHandle = {
  setDye: (dye: ProductDiscDye) => void;
  setSpeed: (speed: number, direction: 1 | -1) => void;
  dispose: () => void;
};

function applyPlanarUvs(geometry: THREE.BufferGeometry) {
  const positions = geometry.getAttribute("position");
  const uvs = new Float32Array(positions.count * 2);
  for (let i = 0; i < positions.count; i++) {
    uvs[i * 2] = 0.5 + positions.getX(i) / (DISC_RADIUS * 2);
    uvs[i * 2 + 1] = 0.5 - positions.getZ(i) / (DISC_RADIUS * 2);
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geometry;
}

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
  let dyeTexture: THREE.CanvasTexture | null = null;
  let speed = 1.15;
  let direction = 1;
  let dyeProgress = 1;
  const progressUniform = { value: 1 };
  const baseUniform = { value: new THREE.Color() };
  for (const material of [plateMaterial, rimMaterial]) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.dyeProgress = progressUniform;
      shader.uniforms.dyeBase = baseUniform;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vDyePosition;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDyePosition = position.xz;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vDyePosition;\nuniform float dyeProgress;\nuniform vec3 dyeBase;")
        .replace("#include <map_fragment>", `
          #ifdef USE_MAP
            vec4 sampledDye = texture2D(map, vMapUv);
            float dyeRadius = length(vDyePosition) / ${DISC_RADIUS.toFixed(2)};
            float dyeEdge = dyeProgress * 1.2 - 0.1 + sin(atan(vDyePosition.y, vDyePosition.x) * 5.0 + dyeProgress * 8.0) * 0.025;
            float dyeReveal = dyeProgress >= 1.0 ? 1.0 : 1.0 - smoothstep(dyeEdge - 0.08, dyeEdge, dyeRadius);
            diffuseColor.rgb *= mix(dyeBase, sampledDye.rgb, dyeReveal);
          #endif
        `);
    };
  }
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
    if (visible && !reduceMotion) {
      const boost = dyeProgress < 1 ? 1 + Math.sin(dyeProgress * Math.PI) * 1.5 : 1;
      disc.rotation.y += delta * speed * direction * boost;
    }
    if (visible && dyeProgress < 1) {
      dyeProgress = Math.min(1, dyeProgress + delta / 2.2);
      progressUniform.value = dyeProgress;
    }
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
    setDye(dye) {
      if (disposed) return;
      dyeTexture?.dispose();
      dyeTexture = new THREE.CanvasTexture(dye.canvas);
      dyeTexture.colorSpace = THREE.SRGBColorSpace;
      dyeTexture.anisotropy = 4;
      if (!plateMaterial.map) {
        applyPlanarUvs(plate.geometry);
        applyPlanarUvs(rim.geometry);
      }
      for (const material of [plateMaterial, rimMaterial]) {
        material.color.set(0xffffff);
        material.map = dyeTexture;
        material.needsUpdate = true;
      }
      baseUniform.value.set(dye.base);
      stamp.visible = dye.showStamp;
      speed = dye.speed;
      direction = dye.direction;
      dyeProgress = dye.animate && !reduceMotion ? 0 : 1;
      progressUniform.value = dyeProgress;
    },
    setSpeed(nextSpeed, nextDirection) {
      speed = nextSpeed;
      direction = nextDirection;
    },
    dispose() {
      if (disposed) return;
      dyeTexture?.dispose();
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
