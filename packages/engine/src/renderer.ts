import * as THREE from "three";
import type { QualitySettings } from "./quality";

export function createRenderer(canvas: HTMLCanvasElement, quality: QualitySettings) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: quality.antialias,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

export function canCreateWebGL(canvas: HTMLCanvasElement) {
  try {
    const probe = canvas.getContext("webgl2") || canvas.getContext("webgl");
    return Boolean(probe);
  } catch {
    return false;
  }
}
