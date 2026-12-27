import * as THREE from "three";
import { randomGenerator } from "@/lib/game/holes";
import type { Wind } from "@/lib/game/physics";

type FoliageKind = "broadleaf" | "pine" | "flat" | "willow";

function createFoliageTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const rand = randomGenerator(1847);

  const leaf = (x: number, y: number, angle: number, length: number, width: number) => {
    const shade = Math.round(155 + rand() * 100);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = `rgb(${shade},${shade},${Math.round(shade * 0.88)})`;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(length * 0.45, -width, length, 0);
    ctx.quadraticCurveTo(length * 0.45, width, 0, 0);
    ctx.fill();
    ctx.strokeStyle = `rgba(90,100,65,0.45)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(1, 0);
    ctx.lineTo(length * 0.85, 0);
    ctx.stroke();
    ctx.restore();
  };

  // Broadleaf cluster.
  for (let b = 0; b < 11; b++) {
    const a = b / 11 * Math.PI * 2 + rand() * 0.35;
    const len = 125 + rand() * 75;
    ctx.strokeStyle = "rgb(105,95,65)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(256, 270);
    ctx.lineTo(256 + Math.cos(a) * len, 256 + Math.sin(a) * len);
    ctx.stroke();
    for (let j = 1; j <= 9; j++) {
      const t = j / 9;
      const x = 256 + Math.cos(a) * len * t;
      const y = 256 + Math.sin(a) * len * t;
      for (const side of [-1, 1]) {
        leaf(x, y, a + side * (0.55 + rand() * 0.65), 30 + rand() * 27, 12 + rand() * 10);
      }
    }
  }

  // Pine branch, growing upward from the bottom of its tile.
  ctx.save();
  ctx.translate(512, 0);
  ctx.strokeStyle = "rgb(110,95,65)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(256, 500);
  ctx.lineTo(256, 18);
  ctx.stroke();
  for (let j = 0; j < 30; j++) {
    const t = j / 30;
    const y = 490 - t * 465;
    const spread = (1 - t) * 205 * Math.min(1, 0.35 + t * 4) + 18;
    for (const side of [-1, 1]) {
      const ex = 256 + side * spread * (0.8 + rand() * 0.2);
      const ey = y - 35 - rand() * 25;
      ctx.strokeStyle = "rgb(115,110,75)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(256, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      for (let n = 0; n < 12; n++) {
        const f = n / 12;
        const x = 256 + (ex - 256) * f;
        const yy = y + (ey - y) * f;
        for (const s of [-1, 1]) {
          const shade = Math.round(150 + rand() * 105);
          ctx.strokeStyle = `rgb(${shade},${shade},${Math.round(shade * 0.9)})`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(x, yy);
          ctx.lineTo(x + side * (12 + rand() * 15), yy + s * (12 + rand() * 12) - 5);
          ctx.stroke();
        }
      }
    }
  }
  ctx.restore();

  // Hanging willow strands.
  ctx.save();
  ctx.translate(1024, 0);
  for (let s = 0; s < 7; s++) {
    const x0 = 55 + s * 67;
    const end = 400 + rand() * 100;
    ctx.strokeStyle = "rgb(125,120,80)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(256 + (x0 - 256) * 0.45, 5);
    ctx.quadraticCurveTo(x0, 100, x0 + (rand() - 0.5) * 30, end);
    ctx.stroke();
    for (let y = 15; y < end; y += 17) {
      const t = Math.min(1, y / 120);
      const x = 256 + (x0 - 256) * (0.45 + 0.55 * t);
      for (const side of [-1, 1]) {
        leaf(x, y, Math.PI / 2 + side * (0.3 + rand() * 0.4), 25 + rand() * 18, 6 + rand() * 4);
      }
    }
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createFoliageGeometry(kind: FoliageKind, detail: number) {
  const rand = randomGenerator(kind === "pine" ? 91 : kind === "willow" ? 37 : 123);
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [];
  const motion: number[] = [], colors: number[] = [], indices: number[] = [];
  const tile = kind === "pine" ? 1 : kind === "willow" ? 2 : 0;

  function card(center: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, flex: [number, number], shade = 1) {
    const start = positions.length / 3;
    const seed = rand();
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (const [a, b] of corners) {
      const p = center.clone().addScaledVector(u, a).addScaledVector(v, b);
      positions.push(p.x, p.y, p.z);
      const n = new THREE.Vector3(p.x, p.y * 0.8 + 0.35, p.z);
      if (n.lengthSq() < 0.001) n.set(0, 1, 0);
      n.normalize();
      normals.push(n.x, n.y, n.z);
      uvs.push((tile + (a < 0 ? 0.01 : 0.99)) / 3, b < 0 ? 0.01 : 0.99);
      motion.push(flex[0] + (b + 1) * 0.5 * (flex[1] - flex[0]), seed);
      const light = THREE.MathUtils.clamp(shade * (0.78 + 0.22 * (p.y + 0.5)), 0.55, 1.15);
      colors.push(light, light, light);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  if (kind === "pine") {
    const tiers = detail < 0.8 ? 5 : 7;
    const perTier = detail < 0.8 ? 5 : 7;
    for (let tier = 0; tier < tiers; tier++) {
      const t = tier / tiers;
      const y = -0.43 + t * 0.88;
      const radius = (1 - t) * 0.98;
      for (let j = 0; j < perTier; j++) {
        const a = j / perTier * Math.PI * 2 + tier * 2.4 + (rand() - 0.5) * 0.3;
        const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
        const len = radius * (0.88 + rand() * 0.16);
        const drop = 0.10 + (1 - t) * 0.06;
        const center = dir.clone().multiplyScalar(len * 0.5);
        center.y = y - drop * 0.5;
        const v = dir.clone().multiplyScalar(len * 0.5);
        v.y = -drop * 0.5;
        const width = Math.max(0.16, len * 0.48);
        card(center, side.clone().multiplyScalar(width), v, [0.35 + t * 0.3, 0.85 + t * 0.35], 0.9 + t * 0.15);
        if (detail >= 0.8 || j % 2 === 0) {
          const vertical = side.clone().multiplyScalar(width * 0.45);
          vertical.y = width * 0.65;
          card(center, vertical, v, [0.35 + t * 0.3, 0.85 + t * 0.35], 0.85 + t * 0.15);
        }
      }
    }
    card(new THREE.Vector3(0, 0.43, 0), new THREE.Vector3(0.13, 0, 0), new THREE.Vector3(0, 0.09, 0), [0.7, 1.1]);
    card(new THREE.Vector3(0, 0.43, 0), new THREE.Vector3(0, 0, 0.13), new THREE.Vector3(0, 0.09, 0), [0.7, 1.1]);
  } else if (kind === "willow") {
    for (let j = 0; j < 3; j++) {
      const a = j / 3 * Math.PI;
      card(
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(a) * 1.25, 0, Math.sin(a) * 1.25),
        new THREE.Vector3(0, 0.5, 0),
        [1.5, 0.25],
      );
    }
  } else {
    const count = Math.round((kind === "flat" ? 72 : 36) * detail);
    for (let i = 0; i < count; i++) {
      const y = 1 - 2 * (i + 0.5) / count;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.399963 + rand() * 0.3;
      const normal = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      const center = normal.clone().multiplyScalar(i % 4 === 0 ? 0.35 : 0.55 + rand() * 0.25);
      if (kind === "flat") {
        const angle = i * 2.399963;
        const radius = Math.sqrt((i + 0.5) / count) * 0.85;
        center.set(Math.cos(angle) * radius, -0.8 + rand() * (1.2 - radius * 0.4), Math.sin(angle) * radius);
      }
      const tangent = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      const bitangent = new THREE.Vector3().crossVectors(normal, tangent).normalize();
      if (i % 3 === 0) {
        bitangent.copy(normal);
      } else if (i % 3 === 1) {
        tangent.lerp(normal, 0.65).normalize();
      }
      if (kind === "flat" && i % 2 === 0) {
        tangent.set(Math.cos(a), 0, Math.sin(a));
        bitangent.set(-Math.sin(a), 0, Math.cos(a));
      }
      const size = 0.46 * (0.85 + rand() * 0.3) / Math.sqrt(Math.max(0.65, detail));
      const flex = 0.65 + center.length() * 0.45;
      card(center, tangent.multiplyScalar(size), bitangent.multiplyScalar(size), [flex, flex + 0.12], i % 4 === 0 ? 0.75 : 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("leafMotion", new THREE.Float32BufferAttribute(motion, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

export function createTreeWind(scene: THREE.Scene, detailed: boolean) {
  const texture = createFoliageTexture();
  const uniforms = {
    treeWind: { value: new THREE.Vector3() },
    treeTime: { value: 0 },
    treeFlutter: { value: 0 },
  };

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    color: 0xffffff,
    roughness: 0.85,
    side: THREE.DoubleSide,
    alphaTest: 0.32,
    vertexColors: true,
  });
  const depth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: texture,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
  });

  const compile: THREE.Material["onBeforeCompile"] = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec2 leafMotion;
        uniform vec3 treeWind;
        uniform float treeTime;
        uniform float treeFlutter;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        {
          #ifdef USE_INSTANCING
            mat4 treeMatrix = modelMatrix * instanceMatrix;
          #else
            mat4 treeMatrix = modelMatrix;
          #endif
          mat3 treeBasis = mat3(treeMatrix);
          float windSpeed = length(treeWind);
          if (windSpeed > 0.001) {
            vec3 windDir = treeWind / windSpeed;
            vec3 treeWorld = (treeMatrix * vec4(position, 1.0)).xyz;
            float wave = sin(treeTime - dot(treeWorld.xz, windDir.xz) * 0.12);
            float flutter = sin(treeFlutter + leafMotion.y * 6.283185 + position.x * 2.0);
            float bend = 0.09 * windSpeed + 0.045 * sqrt(windSpeed);
            vec3 offset = windDir * bend * leafMotion.x * (0.82 + 0.18 * wave);
            offset += windDir * flutter * 0.018 * windSpeed * leafMotion.x;
            offset.y += cos(treeFlutter + leafMotion.y * 6.283185) * 0.012 * windSpeed * leafMotion.x;
            transformed += vec3(
              dot(treeBasis[0], offset) / max(dot(treeBasis[0], treeBasis[0]), 0.00001),
              dot(treeBasis[1], offset) / max(dot(treeBasis[1], treeBasis[1]), 0.00001),
              dot(treeBasis[2], offset) / max(dot(treeBasis[2], treeBasis[2]), 0.00001)
            );
          }
        }`);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      THREE.ShaderChunk.normal_fragment_begin.replace("normal *= faceDirection;", ""),
    );
  };
  material.onBeforeCompile = compile;
  depth.onBeforeCompile = compile;

  // Loose leaves make the wind direction readable, including wind toward or away from the camera.
  const leafCount = detailed ? 70 : 35;
  const leafShape = new THREE.BufferGeometry();
  leafShape.setAttribute("position", new THREE.Float32BufferAttribute([
    0, -0.09, 0, 0.045, 0, 0, 0, 0.09, 0,
    0, -0.09, 0, 0, 0.09, 0, -0.045, 0, 0,
  ], 3));
  leafShape.computeVertexNormals();
  const driftingMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x302c18, side: THREE.DoubleSide });
  const drifting = new THREE.InstancedMesh(leafShape, driftingMaterial, leafCount);
  drifting.frustumCulled = false;
  drifting.raycast = () => {};
  const rand = randomGenerator(552);
  const seeds = Array.from({ length: leafCount }, () => [rand(), rand(), rand(), rand() * Math.PI * 2]);
  seeds.forEach((_, i) => drifting.setColorAt(i, new THREE.Color([0x6d8b35, 0x8b9340, 0xa18b3e, 0x527b30][i % 4])));
  scene.add(drifting);

  const current = new THREE.Vector3();
  const travel = new THREE.Vector2();
  const dummy = new THREE.Object3D();
  let initialized = false;
  const wrap = (v: number, range: number) => ((v % range) + range) % range - range / 2;

  return {
    material,
    update(delta: number, wind: Wind, camera: THREE.Camera, ground: number) {
      const targetX = wind.x, targetZ = -wind.z;
      if (!initialized) {
        current.set(targetX, 0, targetZ);
        initialized = true;
      } else {
        current.x += (targetX - current.x) * (1 - Math.exp(-delta * 3));
        current.z += (targetZ - current.z) * (1 - Math.exp(-delta * 3));
      }
      uniforms.treeWind.value.copy(current);
      const speed = current.length();
      uniforms.treeTime.value += delta * (0.8 + speed * 0.35);
      uniforms.treeFlutter.value += delta * (2.0 + speed * 1.65);
      travel.x += current.x * delta;
      travel.y += current.z * delta;

      const visible = speed < 0.2 ? 0 : Math.min(leafCount, Math.ceil(leafCount * (0.25 + speed / 6)));
      drifting.count = visible;
      drifting.visible = visible > 0;
      const forward = camera.getWorldDirection(new THREE.Vector3());
      forward.y = 0;
      if (forward.lengthSq() > 0.001) forward.normalize();
      const cx = camera.position.x + forward.x * 12;
      const cz = camera.position.z + forward.z * 12;
      for (let i = 0; i < visible; i++) {
        const [a, b, c, phase] = seeds[i];
        dummy.position.set(
          cx + wrap(a * 36 + travel.x - cx, 36),
          ground + 0.5 + b * 7 + Math.sin(uniforms.treeTime.value + phase) * 0.25,
          cz + wrap(c * 36 + travel.y - cz, 36),
        );
        dummy.rotation.set(
          uniforms.treeFlutter.value * 0.35 + phase,
          phase + uniforms.treeTime.value,
          Math.sin(uniforms.treeTime.value * 1.3 + phase),
        );
        dummy.scale.setScalar(dummy.position.distanceTo(camera.position) < 5 ? 0 : 1.1);
        dummy.updateMatrix();
        drifting.setMatrixAt(i, dummy.matrix);
      }
      drifting.instanceMatrix.needsUpdate = true;
    },
    attach(mesh: THREE.Mesh) {
      mesh.customDepthMaterial = depth;
    },
    dispose() {
      texture.dispose();
      depth.dispose();
    },
  };
}

export function createBirchTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const rand = randomGenerator(44);
  ctx.fillStyle = "#d8d4c5";
  ctx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 100; i++) {
    ctx.fillStyle = `rgba(55,52,45,${0.25 + rand() * 0.55})`;
    ctx.fillRect(rand() * 128, rand() * 256, 5 + rand() * 35, 1 + rand() * 4);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
