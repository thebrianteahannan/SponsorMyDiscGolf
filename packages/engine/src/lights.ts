import * as THREE from "three";

export function addStudioLights(scene: THREE.Scene) {
  scene.add(new THREE.AmbientLight(0xfff6dc, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(-7, 14, 9);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xb9dcff, 0.4);
  fill.position.set(9, 5, -4);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 0.7);
  rim.position.set(2, 2, -12);
  scene.add(rim);
}

export function addDuskCourseLights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(0x9eb6d4, 0x1b2418, 0.7));
  const sun = new THREE.DirectionalLight(0xffd2a1, 1.4);
  sun.position.set(-20, 18, 8);
  scene.add(sun);
}
