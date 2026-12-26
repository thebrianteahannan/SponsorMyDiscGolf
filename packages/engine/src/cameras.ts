import * as THREE from "three";

export function createProductCamera() {
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  camera.position.set(0, 13, 44);
  camera.lookAt(0, 0, 0);
  return camera;
}

/** Reserved for the later game. Not used by the website. */
export function createChaseCamera() {
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
  camera.position.set(0, 4, 10);
  camera.lookAt(0, 1, 0);
  return camera;
}
