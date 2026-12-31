import * as THREE from "three";
import { courseDressing } from "@/lib/game/courseDressing";
import { courseBenches } from "@/lib/game/coursePerches";
import type { Hole } from "@/lib/game/holes";
import { hasTerrain, terrainHeight } from "@/lib/game/terrain";
import { drape } from "./sceneTerrain";
import { createFoliageGeometry } from "./treeFoliage";

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);

function forestFloorTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const image = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const speck = n - Math.floor(n);
        const dirt = speck > 0.72;
        const leaf = speck < 0.28;
        const i = (y * 256 + x) * 4;
        image.data[i] = dirt ? 122 : leaf ? 78 : 96;
        image.data[i + 1] = dirt ? 96 : leaf ? 92 : 98;
        image.data[i + 2] = dirt ? 58 : leaf ? 52 : 62;
        image.data[i + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function addCourseDressing(scene: THREE.Scene, hole: Hole, shadows: boolean, bark: THREE.Texture) {
  const dress = courseDressing(hole);
  const dummy = new THREE.Object3D();
  const floors: THREE.Texture[] = [];
  if (dress.wooded) {
    const groundFloor = forestFloorTexture();
    groundFloor.repeat.set(64, 64);
    const fairwayFloor = groundFloor.clone();
    fairwayFloor.repeat.set(4, 4);
    fairwayFloor.needsUpdate = true;
    floors.push(groundFloor, fairwayFloor);
    const ground = scene.getObjectByName("course-ground") as THREE.Mesh | undefined;
    const groundMaterial = ground?.material as THREE.MeshStandardMaterial | undefined;
    if (groundMaterial) {
      groundMaterial.map = groundFloor;
      groundMaterial.color.set(0xffffff);
      groundMaterial.needsUpdate = true;
    }
    scene.traverse((object) => {
      if (object.name !== "course-fairway") return;
      const material = (object as THREE.Mesh).material as THREE.MeshStandardMaterial;
      material.map = fairwayFloor;
      material.color.set(0xffffff);
      material.needsUpdate = true;
    });
  }

  const bushGeometry = createFoliageGeometry("broadleaf", shadows ? 0.8 : 0.6);
  const bushMaterial = new THREE.MeshStandardMaterial({ color: 0x3f7a32, roughness: 1 });
  const palmetto = dress.region === "florida";
  if (dress.bushes.length) {
    const bushes = new THREE.InstancedMesh(bushGeometry, bushMaterial, dress.bushes.length);
    bushes.name = "course-bushes";
    dress.bushes.forEach((bush, i) => {
      const base = terrainHeight(hole, bush);
      dummy.position.copy(vec(bush.x, base + bush.h * 0.45, bush.z));
      dummy.rotation.set(0, i * 1.3, 0);
      dummy.scale.set(bush.r * (palmetto ? 1.25 : 1), bush.h * (palmetto ? 0.7 : 0.95), bush.r * (palmetto ? 1.15 : 1));
      dummy.updateMatrix();
      bushes.setMatrixAt(i, dummy.matrix);
      bushes.setColorAt(i, new THREE.Color(palmetto ? (i % 2 ? 0x6f8f3a : 0x5d8234) : (i % 2 ? 0x3d742f : 0x4a8336)));
    });
    bushes.castShadow = shadows;
    bushes.receiveShadow = shadows;
    scene.add(bushes);
  } else {
    bushGeometry.dispose();
    bushMaterial.dispose();
  }

  const benches = courseBenches(hole);
  if (benches.length) {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.86 });
    const seatGeo = new THREE.BoxGeometry(1.5, 0.08, 0.42);
    const legGeo = new THREE.BoxGeometry(0.08, 0.42, 0.08);
    const benchMesh = new THREE.Group();
    benchMesh.name = "course-benches";
    for (const bench of benches) {
      const seat = new THREE.Mesh(seatGeo, wood);
      const base = terrainHeight(hole, bench);
      seat.position.copy(vec(bench.x, base + 0.42, bench.z));
      seat.rotation.y = bench.yaw;
      seat.castShadow = shadows;
      seat.receiveShadow = shadows;
      benchMesh.add(seat);
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, wood);
        leg.position.copy(vec(
          bench.x + Math.cos(bench.yaw) * side * 0.58,
          base + 0.21,
          bench.z - Math.sin(bench.yaw) * side * 0.58,
        ));
        leg.castShadow = shadows;
        benchMesh.add(leg);
      }
    }
    scene.add(benchMesh);
  }

  dress.patches.forEach((patch, index) => {
    const geometry = patch.kind === "concrete" ? new THREE.PlaneGeometry(2, 2) : new THREE.CircleGeometry(1, 28);
    const material = new THREE.MeshStandardMaterial({
      color: patch.kind === "sand" ? 0xd8c48a : patch.kind === "concrete" ? 0xb7b3aa : 0x8a6844,
      roughness: 1,
      polygonOffset: true,
      polygonOffsetFactor: patch.kind === "dirt" ? -2 : -3,
      polygonOffsetUnits: -2 - index,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = patch.kind === "sand" ? "course-sand" : patch.kind === "concrete" ? "course-concrete" : "course-dirt";
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = patch.rotation;
    mesh.scale.set(patch.rx, patch.rz, 1);
    // Separate heights keep overlapping patches from fighting for the same depth.
    const lift = patch.kind === "sand" ? 0.034 : patch.kind === "concrete" ? 0.04 : 0.026;
    mesh.position.copy(vec(patch.x, lift + index * 0.0004, patch.z));
    mesh.receiveShadow = shadows;
    if (hasTerrain(hole)) drape(mesh, hole);
    scene.add(mesh);
  });

  if (dress.roots.length) {
    const rootGeometry = new THREE.CylinderGeometry(0.07, 0.12, 1, 5);
    const rootMaterial = new THREE.MeshStandardMaterial({ map: bark, color: 0x6d5844, roughness: 1 });
    const roots = new THREE.InstancedMesh(rootGeometry, rootMaterial, dress.roots.length);
    roots.name = "course-roots";
    dress.roots.forEach((root, i) => {
      dummy.position.copy(vec(root.x, terrainHeight(hole, root) + 0.04, root.z));
      dummy.rotation.set(Math.PI / 2, root.rot, 0);
      dummy.scale.set(1, root.len, 1);
      dummy.updateMatrix();
      roots.setMatrixAt(i, dummy.matrix);
    });
    roots.receiveShadow = shadows;
    scene.add(roots);
  }

  if (!dress.limbs.length) return floors;
  const limbGeometry = new THREE.CylinderGeometry(0.55, 1, 1, 7);
  const limbMaterial = new THREE.MeshStandardMaterial({ map: bark, color: 0xc4b09a, roughness: 1 });
  const limbs = new THREE.InstancedMesh(limbGeometry, limbMaterial, dress.limbs.length);
  limbs.name = "course-limbs";
  const up = new THREE.Vector3(0, 1, 0);
  const leafGeometry = createFoliageGeometry("broadleaf", 0.55);
  const leafMaterial = new THREE.MeshStandardMaterial({ color: 0x3d732c, roughness: 1 });
  const leafSlots = dress.limbs.reduce((n, limb) => n + limb.leaves * 3, 0);
  const leaves = leafSlots ? new THREE.InstancedMesh(leafGeometry, leafMaterial, leafSlots) : null;
  const roots: THREE.Vector3[][] = [];
  let leafIndex = 0;
  dress.limbs.forEach((limb, i) => {
    const from = vec(limb.x0, limb.y0, limb.z0);
    const to = vec(limb.x1, limb.y1, limb.z1);
    const direction = to.clone().sub(from);
    dummy.position.copy(from).add(to).multiplyScalar(0.5);
    dummy.quaternion.setFromUnitVectors(up, direction.clone().normalize());
    dummy.scale.set(limb.radius * 1.35, direction.length(), limb.radius * 1.35);
    dummy.updateMatrix();
    limbs.setMatrixAt(i, dummy.matrix);
    for (let k = 0; k < limb.leaves * 3 && leaves; k++) {
      const t = 0.35 + k * 0.18;
      dummy.position.set(
        from.x + (to.x - from.x) * t,
        from.y + (to.y - from.y) * t + 0.15,
        from.z + (to.z - from.z) * t,
      );
      dummy.rotation.set(0, i + k, 0);
      dummy.scale.setScalar(0.55 + (k % 2) * 0.2);
      dummy.updateMatrix();
      leaves.setMatrixAt(leafIndex, dummy.matrix);
      leaves.setColorAt(leafIndex++, new THREE.Color(limb.banyan ? 0x2f6a32 : 0x3a6e2c));
    }
    if (limb.banyan) {
      const hangs: THREE.Vector3[] = [];
      for (const t of [0.45, 0.7]) {
        const x = limb.x0 + (limb.x1 - limb.x0) * t;
        const z = limb.z0 + (limb.z1 - limb.z0) * t;
        const top = limb.y0 + (limb.y1 - limb.y0) * t;
        hangs.push(vec(x, top, z), vec(x, terrainHeight(hole, { x, z }) + 0.05, z));
      }
      roots.push(hangs);
    }
  });
  limbs.castShadow = shadows;
  scene.add(limbs);
  if (leaves) {
    leaves.count = leafIndex;
    leaves.castShadow = shadows;
    scene.add(leaves);
  } else {
    leafGeometry.dispose();
    leafMaterial.dispose();
  }
  if (roots.length) {
    const rootMesh = new THREE.InstancedMesh(limbGeometry, limbMaterial, roots.length * 2);
    rootMesh.name = "course-banyan-roots";
    let rootIndex = 0;
    for (const hangs of roots) {
      for (let i = 0; i < hangs.length; i += 2) {
        const direction = hangs[i + 1].clone().sub(hangs[i]);
        dummy.position.copy(hangs[i]).add(hangs[i + 1]).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(up, direction.clone().normalize());
        dummy.scale.set(0.05, Math.max(0.2, direction.length()), 0.05);
        dummy.updateMatrix();
        rootMesh.setMatrixAt(rootIndex++, dummy.matrix);
      }
    }
    scene.add(rootMesh);
  }
  return floors;
}
