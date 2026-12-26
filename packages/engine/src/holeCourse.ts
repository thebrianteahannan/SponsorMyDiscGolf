import * as THREE from "three";
import { createBarkTexture, createPadTexture, createTurfTexture } from "./holeTextures";

export const BASKET_X = -1.6;
export const BASKET_Z = 64;
export const BASKET_SCALE = 4.2;

export type HoleCourse = {
  group: THREE.Group;
  dispose: () => void;
};

function seeded(n: number) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function turfMaterial(map: THREE.Texture, repeatX: number, repeatY: number) {
  map.repeat.set(repeatX, repeatY);
  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.92,
    metalness: 0,
  });
}

function roughHeight(x: number, z: number) {
  const corridor = Math.max(0, Math.abs(x) - 8);
  const wave = Math.sin(x * 0.07) * Math.cos(z * 0.05) * 0.35 + Math.sin(z * 0.11 + x * 0.04) * 0.22;
  return corridor * 0.015 + wave * Math.min(1, corridor / 6);
}

function makeRough(map: THREE.Texture, shadows: boolean) {
  const geometry = new THREE.PlaneGeometry(420, 520, 72, 88);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i) + 36;
    position.setY(i, roughHeight(x, z));
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, turfMaterial(map, 48, 60));
  mesh.position.set(0, 0, 36);
  mesh.receiveShadow = shadows;
  return mesh;
}

function canopyBlob(radius: number, seed: number, color: number) {
  const geometry = new THREE.SphereGeometry(radius, 14, 10);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const wobble = 0.78 + seeded(seed + i * 1.7) * 0.4;
    position.setXYZ(i, position.getX(i) * wobble, position.getY(i) * (0.82 + seeded(seed + i) * 0.3), position.getZ(i) * wobble);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0 }),
  );
  return mesh;
}

function tree(x: number, z: number, scale: number, bark: THREE.Texture, shadows: boolean) {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16 * scale, 0.28 * scale, 3.4 * scale, 8),
    new THREE.MeshStandardMaterial({ map: bark, roughness: 0.94, metalness: 0 }),
  );
  trunk.position.y = 1.7 * scale;
  trunk.castShadow = shadows;
  group.add(trunk);

  const clusters: Array<[number, number, number, number, number]> = [
    [0, 3.5, 0, 1.55, 0x1f5a30],
    [0.7, 4.1, 0.2, 1.15, 0x276b38],
    [-0.65, 4.0, -0.15, 1.2, 0x1b522c],
    [0.15, 4.8, -0.35, 1.05, 0x2f7a40],
    [-0.2, 4.55, 0.55, 0.95, 0x245f34],
  ];
  clusters.forEach(([cx, cy, cz, radius, color], index) => {
    const blob = canopyBlob(radius * scale, x * 13 + z * 7 + index * 9, color);
    blob.position.set(cx * scale, cy * scale, cz * scale);
    blob.castShadow = shadows;
    group.add(blob);
  });
  group.position.set(x, roughHeight(x, z), z);
  group.rotation.y = seeded(x * 3 + z) * Math.PI;
  return group;
}

function basket(shadows: boolean) {
  const group = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xc9d0d6, metalness: 0.72, roughness: 0.28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x8e99a3, metalness: 0.65, roughness: 0.34 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.2, 10), metal);
  pole.position.y = 0.6;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.05, 12), dark);
  base.position.y = 0.025;
  const tray = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.012, 6, 24), metal);
  tray.rotation.x = Math.PI / 2;
  tray.position.y = 0.7;
  const trayBottom = new THREE.Mesh(new THREE.CircleGeometry(0.29, 16), metal);
  trayBottom.rotation.x = -Math.PI / 2;
  trayBottom.position.y = 0.54;
  const bottom = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.012, 6, 20), metal);
  bottom.rotation.x = Math.PI / 2;
  bottom.position.y = 0.54;
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.33, 0.018, 8, 24),
    new THREE.MeshStandardMaterial({ color: 0xe0b43a, roughness: 0.4, metalness: 0.25 }),
  );
  band.rotation.x = Math.PI / 2;
  band.position.y = 1.18;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), metal);
  cap.position.y = 1.2;
  group.add(pole, base, tray, trayBottom, bottom, band, cap);

  const rod = (from: THREE.Vector3, to: THREE.Vector3, radius: number, material: THREE.Material) => {
    const direction = new THREE.Vector3().subVectors(to, from);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 4), material);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    group.add(mesh);
  };
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    rod(new THREE.Vector3(x * 0.3, 1.18, z * 0.3), new THREE.Vector3(x * 0.16, 0.72, z * 0.16), 0.005, dark);
    rod(new THREE.Vector3(x * 0.34, 0.7, z * 0.34), new THREE.Vector3(x * 0.28, 0.54, z * 0.28), 0.008, metal);
  }
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    rod(
      new THREE.Vector3(Math.cos(angle) * 0.33, 1.18, Math.sin(angle) * 0.33),
      new THREE.Vector3(0, 1.18, 0),
      0.01,
      metal,
    );
  }
  group.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) mesh.castShadow = shadows;
  });
  return group;
}

export function createHoleCourse(treeCount: number, shadows: boolean): HoleCourse {
  const group = new THREE.Group();
  const roughMap = createTurfTexture("rough");
  const fringeMap = createTurfTexture("fringe");
  const fairwayMap = createTurfTexture("fairway");
  const bark = createBarkTexture();
  const pad = createPadTexture();

  const rough = makeRough(roughMap, shadows);
  const fringe = new THREE.Mesh(new THREE.PlaneGeometry(16, 80), turfMaterial(fringeMap, 10, 28));
  fringe.rotation.x = -Math.PI / 2;
  fringe.position.set(0.2, 0.015, 34);
  fringe.receiveShadow = shadows;

  const fairway = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 88), turfMaterial(fairwayMap, 6, 26));
  fairway.rotation.x = -Math.PI / 2;
  fairway.position.set(0.15, 0.03, 38);
  fairway.receiveShadow = shadows;

  const tee = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.08, 1.35),
    new THREE.MeshStandardMaterial({ map: pad, roughness: 0.78, metalness: 0.02 }),
  );
  tee.position.set(0, 0.05, 0.2);
  tee.receiveShadow = shadows;
  tee.castShadow = shadows;

  const pin = basket(shadows);
  pin.position.set(BASKET_X, 0, BASKET_Z);
  pin.scale.setScalar(BASKET_SCALE);

  group.add(rough, fringe, fairway, tee, pin);

  const spots: Array<[number, number, number]> = [
    [-14.5, 12, 1.8],
    [15.2, 16, 2.1],
    [-16, 22, 1.9],
    [14.8, 26, 1.7],
    [-15.4, 32, 2.2],
    [16.2, 36, 1.8],
    [-14.8, 42, 2],
    [15.6, 46, 2.2],
    [-16.2, 52, 1.7],
    [14.6, 56, 1.9],
    [-15.2, 62, 2.1],
    [16.4, 66, 1.7],
    [-14.4, 70, 1.8],
    [15.8, 8, 2],
    [-18, 38, 2.4],
    [18.5, 50, 2.5],
  ];
  const selected = treeCount < spots.length
    ? spots.filter((_, index) => Math.floor(index / 2) % 2 === 0)
    : spots;
  for (const [x, z, scale] of selected) group.add(tree(x, z, scale, bark, shadows));

  return {
    group,
    dispose() {
      group.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        const material = mesh.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material.dispose();
      });
      roughMap.dispose();
      fringeMap.dispose();
      fairwayMap.dispose();
      bark.dispose();
      pad.dispose();
    },
  };
}
