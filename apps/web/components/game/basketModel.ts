import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RAISED_POLE_BOTTOM } from "@/lib/game/raisedBasket";
import { loadGameAds, shuffledAds } from "@/lib/game/adsClient";
import { COLOR_LOOK } from "@/lib/game/layouts";
import type { BasketStyle, PinColor } from "@/lib/game/holes";
import { bandTexture, paintBand } from "./basketBand";

export type BasketLook = { color?: PinColor; style?: BasketStyle };

const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function noise(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function environmentTexture() {
  const texture = canvasTexture(512, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#5f8fc4");
    g.addColorStop(0.35, "#a9c8e4");
    g.addColorStop(0.48, "#eef3f6");
    g.addColorStop(0.52, "#3d5530");
    g.addColorStop(0.7, "#4f6b38");
    g.addColorStop(1, "#24331c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    const rand = noise(7);
    // Tree line and clouds give the metal something to reflect.
    for (let i = 0; i < 40; i++) {
      const x = rand() * 512;
      const h = 10 + rand() * 26;
      ctx.fillStyle = `rgba(30, 48, 26, ${0.5 + rand() * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(x, 128 - h / 2, 8 + rand() * 14, h / 2, 0, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.beginPath();
      ctx.ellipse(rand() * 512, 30 + rand() * 60, 20 + rand() * 30, 5 + rand() * 6, 0, 0, TAU);
      ctx.fill();
    }
    const sun = ctx.createRadialGradient(140, 50, 0, 140, 50, 40);
    sun.addColorStop(0, "rgba(255,250,235,1)");
    sun.addColorStop(1, "rgba(255,250,235,0)");
    ctx.fillStyle = sun;
    ctx.fillRect(100, 10, 80, 80);
  });
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}

function galvanizedTexture() {
  const texture = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = "#c4c9cd";
    ctx.fillRect(0, 0, 256, 256);
    const rand = noise(11);
    for (let i = 0; i < 900; i++) {
      const v = 150 + Math.floor(rand() * 90);
      ctx.fillStyle = `rgba(${v},${v + 3},${v + 6},0.35)`;
      ctx.beginPath();
      ctx.arc(rand() * 256, rand() * 256, 1 + rand() * 5, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = "rgba(90,80,70,0.08)";
      ctx.fillRect(rand() * 256, 0, 1 + rand() * 4, 256);
    }
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function dirtTexture() {
  return canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, "rgba(92,74,52,0.95)");
    g.addColorStop(0.55, "rgba(104,86,60,0.7)");
    g.addColorStop(1, "rgba(104,86,60,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const rand = noise(5);
    for (let i = 0; i < 300; i++) {
      const a = rand() * TAU;
      const r = rand() * 40;
      ctx.fillStyle = rand() > 0.5 ? "rgba(60,48,34,0.5)" : "rgba(140,120,90,0.4)";
      ctx.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 2, 2);
    }
  });
}

function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, segments = 6) {
  const dir = b.clone().sub(a);
  const geometry = new THREE.CylinderGeometry(radius, radius, dir.length(), segments, 1, true);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return geometry.translate(mid.x, mid.y, mid.z);
}

function hoop(radius: number, tube: number, y: number, segments = 48) {
  return new THREE.TorusGeometry(radius, tube, 8, segments).rotateX(Math.PI / 2).translate(0, y, 0);
}

function cylinder(top: number, bottom: number, height: number, y: number, segments = 20) {
  return new THREE.CylinderGeometry(top, bottom, height, segments).translate(0, y, 0);
}

const polar = (r: number, a: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);

function tube(points: THREE.Vector3[], radius: number, segments = 10) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, 6, false);
}

function merged(parts: THREE.BufferGeometry[]) {
  const normalized = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    for (const key of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(key)) g.deleteAttribute(key);
    return g;
  });
  const result = mergeGeometries(normalized);
  parts.forEach((p) => p.dispose());
  normalized.forEach((p) => p.dispose());
  return result;
}

function linkGeometry(detail: boolean) {
  // An oval chain link lying in the XY plane.
  const geometry = new THREE.TorusGeometry(0.0085, 0.0034, detail ? 5 : 3, detail ? 10 : 6);
  return geometry.scale(1, 1.65, 1);
}

export function createBasketModel(shadows: boolean, raised = false, look: BasketLook = {}) {
  const group = new THREE.Group();
  group.name = "basket";
  const detail = shadows;
  const color = look.color ?? "yellow";
  const style = look.style ?? "classic";
  const paint = COLOR_LOOK[color];
  const env = environmentTexture();
  const steelMap = galvanizedTexture();
  const bandMap = bandTexture(color);
  let disposed = false;
  void loadGameAds().then((ads) => {
    if (disposed) return;
    const canvas = bandMap.image as HTMLCanvasElement;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    paintBand(ctx, shuffledAds(ads, "basket")[0]?.business ?? "Sponsor My Disc Golf", color);
    bandMap.needsUpdate = true;
  }).catch(() => {
    // The stock band stays if the sponsor cannot be loaded.
  });
  const dirtMap = dirtTexture();

  const steel = new THREE.MeshStandardMaterial({
    map: steelMap,
    color: style === "tour" ? 0x9aa3aa : style === "park" ? 0xd0d4d8 : 0xb8bec4,
    metalness: 0.8, roughness: style === "park" ? 0.42 : 0.32, envMap: env, envMapIntensity: 1,
  });
  const chainMetal = new THREE.MeshStandardMaterial({
    color: style === "tour" ? 0xb0b6bc : 0xc3c8cd, metalness: 0.9, roughness: 0.28, envMap: env, envMapIntensity: 1.15,
  });
  const band = new THREE.MeshStandardMaterial({
    map: bandMap, metalness: 0.15, roughness: 0.42, envMap: env, envMapIntensity: 0.5,
    emissive: paint.emissive,
  });
  const bandInner = new THREE.MeshStandardMaterial({ color: paint.inner, metalness: 0.15, roughness: 0.5, side: THREE.BackSide });
  const dirt = new THREE.MeshStandardMaterial({
    map: dirtMap, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f33, metalness: 0.4, roughness: 0.55, envMap: env, envMapIntensity: 0.6 });

  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    group.add(mesh);
    return mesh;
  };

  // Dimensions in meters, following standard basket proportions.
  const trayTop = 0.72;
  const trayFloor = 0.52;
  const rimR = 0.33;
  const floorR = 0.285;
  const bandY = 1.2;
  const bandR = 0.33;
  const poleR = 0.022;
  const parts: THREE.BufferGeometry[] = [];

  // Pole, ground sleeve, and collars.
  if (raised) {
    parts.push(cylinder(poleR, poleR, 1.28 - RAISED_POLE_BOTTOM, (1.28 + RAISED_POLE_BOTTOM) / 2));
    parts.push(cylinder(0.04, 0.04, 0.03, RAISED_POLE_BOTTOM + 0.015));
  } else {
    parts.push(cylinder(poleR, poleR, 1.28, 0.64));
    parts.push(cylinder(0.03, 0.032, 0.22, 0.01));
    parts.push(hoop(0.031, 0.005, 0.12, 24));
  }
  parts.push(cylinder(0.036, 0.036, 0.06, trayFloor - 0.01));
  parts.push(cylinder(0.032, 0.032, 0.06, bandY));

  // Wire cage tray.
  const midR = (rimR + floorR) / 2 + 0.01;
  const midY = (trayTop + trayFloor) / 2;
  parts.push(hoop(rimR, 0.011, trayTop, 64));
  parts.push(hoop(floorR, 0.007, trayFloor, 64));
  parts.push(hoop(midR, 0.005, midY, 64));
  parts.push(hoop(floorR * 0.55, 0.005, trayFloor - 0.004, 36));
  const wires = style === "park" ? (detail ? 18 : 12) : style === "tour" ? (detail ? 32 : 20) : (detail ? 28 : 18);
  for (let i = 0; i < wires; i++) {
    const a = (i / wires) * TAU;
    parts.push(tube([
      polar(0.035, a, trayFloor - 0.01),
      polar(floorR * 0.55, a, trayFloor - 0.004),
      polar(floorR, a, trayFloor),
      polar(midR, a, midY),
      polar(rimR, a, trayTop),
    ], 0.0045, detail ? 12 : 6));
  }
  // Braces under the tray.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    parts.push(rod(polar(poleR, a, trayFloor - 0.1), polar(floorR * 0.8, a, trayFloor - 0.004), 0.007));
  }

  // Top band frame and spokes.
  parts.push(hoop(bandR, 0.008, bandY + 0.05, 64));
  parts.push(hoop(bandR, 0.008, bandY - 0.05, 64));
  parts.push(hoop(0.2, 0.006, bandY - 0.03, 36));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    parts.push(rod(polar(poleR, a, bandY + 0.02), polar(bandR, a, bandY + 0.045), 0.007));
    parts.push(rod(polar(poleR, a, bandY - 0.03), polar(bandR, a, bandY - 0.045), 0.006));
  }

  // Chain catch ring around the pole.
  const catchY = 0.64;
  const catchR = 0.075;
  parts.push(hoop(catchR, 0.007, catchY, 28));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    parts.push(rod(polar(poleR, a, catchY - 0.04), polar(catchR, a, catchY), 0.005));
  }
  add(merged(parts), steel);

  const bandMesh = add(new THREE.CylinderGeometry(bandR, bandR, 0.1, 64, 1, true), band);
  bandMesh.position.y = bandY;
  const inner = new THREE.Mesh(bandMesh.geometry, bandInner);
  inner.position.y = bandY;
  group.add(inner);

  add(new THREE.SphereGeometry(0.026, 16, 8, 0, TAU, 0, Math.PI / 2).translate(0, 1.28, 0), dark);
  const patch = new THREE.Mesh(new THREE.CircleGeometry(0.32, 32).rotateX(-Math.PI / 2).translate(0, 0.02, 0), dirt);
  patch.receiveShadow = shadows;
  if (!raised) group.add(patch);

  // Two staggered rows of hanging chains.
  const links: THREE.Matrix4[] = [];
  const strands: { start: number; end: number; anchor: THREE.Vector3; angle: number }[] = [];
  const rand = noise(41);
  const pitch = detail ? 0.02 : 0.025;
  const rows = style === "park"
    ? [
      { count: 9, r: bandR - 0.012, y: bandY - 0.055, offset: 0 },
      { count: 7, r: 0.2, y: bandY - 0.035, offset: 0.5 },
    ]
    : style === "tour"
      ? [
        { count: 18, r: bandR - 0.012, y: bandY - 0.055, offset: 0 },
        { count: 14, r: 0.2, y: bandY - 0.035, offset: 0.5 },
      ]
      : [
        { count: 12, r: bandR - 0.012, y: bandY - 0.055, offset: 0 },
        { count: 12, r: 0.2, y: bandY - 0.035, offset: 0.5 },
      ];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const twist = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  for (const row of rows) {
    for (let i = 0; i < row.count; i++) {
      const a = ((i + row.offset) / row.count) * TAU;
      const sag = 0.015 + rand() * 0.012;
      const span = row.r - catchR;
      const drop = row.y - catchY;
      const curve = new THREE.CatmullRomCurve3([
        polar(row.r, a, row.y),
        polar(row.r - span * 0.02, a, row.y - drop * 0.3),
        polar(row.r - span * 0.14, a, row.y - drop * 0.58),
        polar(catchR + span * 0.5, a, catchY + 0.07 - sag),
        polar(catchR, a, catchY),
      ]);
      const count = Math.floor(curve.getLength() / pitch);
      strands.push({ start: links.length, end: links.length + count, anchor: polar(row.r, a, row.y), angle: a });
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count;
        const p = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t);
        q.setFromUnitVectors(UP, tangent);
        twist.setFromAxisAngle(UP, a + (j % 2) * Math.PI / 2);
        q.multiply(twist);
        links.push(m.compose(p, q, one).clone());
      }
    }
  }
  const chains = new THREE.InstancedMesh(linkGeometry(detail), chainMetal, links.length);
  links.forEach((matrix, i) => chains.setMatrixAt(i, matrix));
  chains.castShadow = shadows;
  chains.computeBoundingSphere();
  chains.frustumCulled = false;
  group.add(chains);

  let sway: { time: number; dir: THREE.Vector3; strength: number; hit: THREE.Vector3 } | null = null;
  const swing = new THREE.Matrix4();
  const pivot = new THREE.Matrix4();
  const moved = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  const axis = new THREE.Vector3();

  return {
    group,
    hitChains(heading: number, lateral: number, strength: number) {
      const dir = new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading));
      const right = new THREE.Vector3(Math.cos(heading), 0, Math.sin(heading));
      const hit = dir.clone().multiplyScalar(-0.25).addScaledVector(right, lateral / group.scale.x);
      sway = { time: 0, dir, strength, hit };
    },
    update(delta: number) {
      if (!sway) return;
      sway.time += delta;
      const t = sway.time;
      const decay = Math.exp(-t * 3.2);
      if (decay < 0.02) {
        links.forEach((matrix, i) => chains.setMatrixAt(i, matrix));
        chains.instanceMatrix.needsUpdate = true;
        sway = null;
        return;
      }
      axis.crossVectors(UP, sway.dir).normalize();
      for (const strand of strands) {
        const { x, y, z } = strand.anchor;
        const near = Math.max(0.25, 1 - strand.anchor.distanceTo(spot.copy(sway.hit).setY(y)) / 0.5);
        const angle = -Math.sin(t * 11 + (strand.angle % 1)) * 0.3 * decay * near * sway.strength;
        swing.makeRotationAxis(axis, angle);
        pivot.makeTranslation(x, y, z).multiply(swing).multiply(moved.makeTranslation(-x, -y, -z));
        for (let i = strand.start; i < strand.end; i++) chains.setMatrixAt(i, moved.multiplyMatrices(pivot, links[i]));
      }
      chains.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      disposed = true;
      env.dispose();
      steelMap.dispose();
      bandMap.dispose();
      dirtMap.dispose();
    },
  };
}
