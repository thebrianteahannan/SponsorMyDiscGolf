import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DISCS, type DiscType, type Stability } from "@/lib/game/physics";
import { BAG_DISC_RADIUS, bagDiscGeometry, paintBagDisc } from "./bagDiscs";

/** Outer size of the bag in world units. */
export const BAG = { halfWidth: 0.36, height: 0.56, back: -0.32, front: 0.3, stand: 0.72 };
export const BAG_POCKET = { x: 0.07, y: 0.225, z: 0.25 };

function texture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, color = true) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function fabric(base: string, seed: number) {
  return texture(256, 256, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    let s = seed;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    // Woven nylon with a ripstop grid.
    for (let y = 0; y < 256; y += 4) for (let x = 0; x < 256; x += 4) {
      const over = ((x + y) / 4) % 2 === 0;
      ctx.fillStyle = over ? `rgba(255,255,255,${0.03 + rand() * 0.05})` : `rgba(0,0,0,${0.05 + rand() * 0.08})`;
      ctx.fillRect(x, y, 4, 4);
    }
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    for (let i = 0; i < 256; i += 32) { ctx.fillRect(i, 0, 1, 256); ctx.fillRect(0, i, 256, 1); }
    for (let i = 0; i < 10; i++) {
      const g = ctx.createRadialGradient(rand() * 256, rand() * 256, 0, 128, 128, 160);
      g.addColorStop(0, "rgba(0,0,0,0.05)"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    }
  });
}

function weave() {
  return texture(128, 128, (ctx) => {
    for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) {
      const v = ((x + y) / 2) % 2 ? 170 : 90;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }, false);
}

function mesh() {
  return texture(128, 128, (ctx) => {
    ctx.fillStyle = "#0d1116"; ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "#3a4350"; ctx.lineWidth = 2;
    for (let i = -128; i < 128; i += 8) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 128, 128); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i + 128, 0); ctx.lineTo(i, 128); ctx.stroke();
    }
  });
}

function zipper() {
  return texture(128, 16, (ctx) => {
    ctx.fillStyle = "#15191e"; ctx.fillRect(0, 0, 128, 16);
    ctx.fillStyle = "#8d949b";
    for (let x = 0; x < 128; x += 4) ctx.fillRect(x, (x / 4) % 2 ? 4 : 7, 2, 5);
  });
}

function patch() {
  return texture(256, 96, (ctx) => {
    ctx.fillStyle = "#1b222b"; ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = "#7dff5a"; ctx.lineWidth = 3; ctx.setLineDash([6, 4]);
    ctx.strokeRect(8, 8, 240, 80); ctx.setLineDash([]);
    ctx.fillStyle = "#f2f4f5"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "800 26px Arial, sans-serif"; ctx.fillText("SPONSOR MY", 128, 34, 220);
    ctx.fillStyle = "#7dff5a"; ctx.font = "800 30px Arial, sans-serif"; ctx.fillText("DISC GOLF", 128, 66, 220);
  });
}

function environment() {
  const t = texture(256, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "#7fa9d4"); g.addColorStop(0.45, "#eef3f6"); g.addColorStop(0.52, "#4a6436"); g.addColorStop(1, "#24331c");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 128);
  });
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Box-projected UVs keep the fabric weave at a consistent size. */
function project(g: THREE.BufferGeometry, scale = 4) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i) * scale, p.getY(i) * scale);
    else if (ay >= az) uv.setXY(i, p.getX(i) * scale, p.getZ(i) * scale);
    else uv.setXY(i, p.getX(i) * scale, p.getY(i) * scale);
  }
  return g;
}

const box = (w: number, h: number, d: number, r: number, x: number, y: number, z: number) =>
  project(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)).translate(x, y, z));

const tube = (pts: Array<[number, number, number]>, r: number, closed = false, seg = 24) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), seg, r, 6, closed);

/** Points around a rounded rectangle in the XZ plane. */
function outline(w: number, d: number, r: number) {
  const pts: THREE.Vector2[] = [];
  const corners = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]];
  for (const [sx, sz, q] of corners) {
    for (let i = 0; i <= 6; i++) {
      const a = (q + i / 6) * Math.PI / 2;
      pts.push(new THREE.Vector2(sx * (w / 2 - r) + Math.cos(a) * r, sz * (d / 2 - r) + Math.sin(a) * r));
    }
    const last = pts[pts.length - 1];
    for (let i = 1; i < 6; i++) {
      const f = i / 6;
      pts.push(q % 2 ? new THREE.Vector2(last.x, last.y * (1 - 2 * f)) : new THREE.Vector2(last.x * (1 - 2 * f), last.y));
    }
  }
  return pts;
}

/** The front lip dips so the discs inside stay in view. */
const dip = (x: number, z: number, w: number, d: number) => THREE.MathUtils.smoothstep(z, -d * 0.1, d / 2) * (1 - Math.min(1, Math.abs(x) / (w / 2)) ** 4 * 0.6);

const rim = (w: number, d: number, r: number, y: number, t: number, low = 0) =>
  tube(outline(w, d, r).map((p) => [p.x, y - dip(p.x, p.y, w, d) * low, p.y] as [number, number, number]), t, true, 96);

/** Hollow rounded wall that bulges outward like stuffed fabric. */
function shell(w: number, d: number, r: number, y0: number, y1: number, thick: number, bulge: number, low = 0) {
  const pos: number[] = [], idx: number[] = [];
  const rows = 8;
  const ring = (inset: number, t: number) => outline(w - inset * 2, d - inset * 2, Math.max(0.01, r - inset)).map((p) => [p.x, y0 + (y1 - y0 - dip(p.x, p.y, w, d) * low) * t, p.y]);
  const loops: number[][][] = [];
  for (let i = 0; i <= rows; i++) { const t = i / rows; loops.push(ring(-Math.sin(t * Math.PI) * bulge, t)); }
  for (let i = rows; i >= 0; i--) { const t = i / rows; loops.push(ring(thick - Math.sin(t * Math.PI) * bulge, t)); }
  const n = loops[0].length;
  for (const l of loops) for (const p of l) pos.push(...p);
  for (let j = 0; j < loops.length; j++) {
    const k = (j + 1) % loops.length;
    for (let i = 0; i < n; i++) {
      const a = j * n + i, b = j * n + (i + 1) % n, c = k * n + i, e = k * n + (i + 1) % n;
      idx.push(a, c, b, b, c, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return project(g);
}

function strap(pts: Array<[number, number, number]>, width: number, thick: number) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, -thick / 2); shape.lineTo(width / 2, -thick / 2); shape.lineTo(width / 2, thick / 2); shape.lineTo(-width / 2, thick / 2);
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  return project(new THREE.ExtrudeGeometry(shape, { extrudePath: curve, steps: 20, bevelEnabled: false }));
}

function merge(parts: THREE.BufferGeometry[]) {
  const flat = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
    return g;
  });
  const out = mergeGeometries(flat);
  parts.forEach((p) => p.dispose());
  flat.forEach((p) => p.dispose());
  return out;
}

export type BagDisc = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** An open-top disc golf bag with its lid flipped back. */
export function createDiscBagModel(bag: THREE.Group, shadows: boolean) {
  const env = environment();
  const bump = weave();
  const maps = { body: fabric("#2a3d52", 3), panel: fabric("#35506c", 5), trim: fabric("#1a1f26", 9), mesh: mesh(), zip: zipper(), patch: patch() };
  const cloth = (map: THREE.Texture, roughness = 0.88) => new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.6, roughness, metalness: 0 });
  const body = cloth(maps.body), panel = cloth(maps.panel), trim = cloth(maps.trim, 0.8);
  const liner = new THREE.MeshStandardMaterial({ color: "#151a20", roughness: 0.95 });
  const accent = new THREE.MeshStandardMaterial({ color: "#5fd34a", roughness: 0.6 });
  const net = new THREE.MeshStandardMaterial({ map: maps.mesh, roughness: 0.9 });
  const zip = new THREE.MeshStandardMaterial({ map: maps.zip, roughness: 0.5, metalness: 0.3 });
  const metal = new THREE.MeshStandardMaterial({ color: "#b9c0c6", metalness: 0.85, roughness: 0.3, envMap: env, envMapIntensity: 0.9 });
  const rubber = new THREE.MeshStandardMaterial({ color: "#121417", roughness: 0.7 });
  const bottle = new THREE.MeshStandardMaterial({ color: "#dfe7ec", roughness: 0.25, metalness: 0.1, envMap: env, envMapIntensity: 0.5 });
  const label = new THREE.MeshStandardMaterial({ map: maps.patch, roughness: 0.7 });

  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const put = (m: THREE.Material, ...g: THREE.BufferGeometry[]) => parts.set(m, [...(parts.get(m) ?? []), ...g]);

  const W = 0.46, D = 0.44, H = 0.4, wall = 0.03, low = 0.12;

  // Padded, slightly bulged shell with an open top.
  put(body, shell(W, D, 0.09, 0.04, H, wall, 0.012, low));
  put(liner, shell(W - wall * 2 + 0.004, D - wall * 2 + 0.004, 0.06, 0.08, H - 0.004, 0.004, 0.006, low));
  put(liner, box(W - wall * 2, 0.02, D - wall * 2, 0.008, 0, 0.1, 0));
  put(liner, box(W - wall * 2 - 0.02, 0.1, D - wall * 2 - 0.02, 0.01, 0, 0, 0).rotateX(0.23).translate(0, 0.1, 0));
  // Reinforced base and feet.
  put(rubber, shell(W + 0.016, D + 0.016, 0.098, 0.015, 0.07, 0.02, 0));
  put(rubber, box(W - 0.02, 0.04, D - 0.02, 0.015, 0, 0.035, 0));
  for (const x of [-0.17, 0.17]) for (const z of [-0.15, 0.15]) put(rubber, new THREE.CylinderGeometry(0.022, 0.028, 0.02, 10).translate(x, 0.01, z));
  // Rolled rim and piping.
  put(trim, rim(W - wall / 2, D - wall / 2, 0.075, H, 0.017, low));
  put(accent, rim(W + 0.012, D + 0.012, 0.096, H - 0.035, 0.005, low * 0.9));
  put(trim, rim(W + 0.018, D + 0.018, 0.099, 0.072, 0.007));

  // Front pocket holding the sand bag.
  put(panel, box(0.34, 0.17, 0.07, 0.03, 0, 0.145, D / 2 + 0.025));
  put(trim, box(0.28, 0.012, 0.05, 0.005, 0, 0.23, D / 2 + 0.03));

  // Zippers and pulls.
  const zipStrip = (len: number, x: number, y: number, z: number, ry = 0, rz = 0) => {
    const g = new THREE.PlaneGeometry(len, 0.016);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len * 12);
    return g.rotateZ(rz).rotateY(ry).translate(x, y, z);
  };
  put(zip, zipStrip(0.26, 0, 0.19, D / 2 + 0.061));
  put(metal, box(0.012, 0.028, 0.008, 0.003, 0.1, 0.175, D / 2 + 0.066));

  // Lid folded down the back of the bag.
  const lidLen = 0.24, lidTilt = 1.8;
  const lidAt = new THREE.Vector3(0, H - 0.01, -D / 2 - 0.01).add(new THREE.Vector3(0, 0, lidLen / 2).applyAxisAngle(new THREE.Vector3(1, 0, 0), lidTilt));
  const onLid = (g: THREE.BufferGeometry) => g.rotateX(lidTilt).translate(lidAt.x, lidAt.y, lidAt.z);
  put(panel, onLid(box(W - 0.06, 0.022, lidLen, 0.01, 0, 0, 0)));
  put(trim, onLid(rim(W - 0.07, lidLen - 0.01, 0.04, 0, 0.008)));

  // Side pocket and bottle holder.
  put(panel, box(0.08, 0.24, 0.28, 0.035, -W / 2 - 0.03, 0.18, 0));
  put(zip, zipStrip(0.2, -W / 2 - 0.071, 0.26, 0, -Math.PI / 2));
  put(metal, box(0.008, 0.028, 0.012, 0.003, -W / 2 - 0.076, 0.245, 0.07));
  put(net, project(new THREE.CylinderGeometry(0.058, 0.052, 0.2, 18, 1, true).translate(W / 2 + 0.05, 0.17, 0), 8));
  put(trim, new THREE.TorusGeometry(0.058, 0.008, 6, 20).rotateX(Math.PI / 2).translate(W / 2 + 0.05, 0.27, 0));
  put(rubber, new THREE.CylinderGeometry(0.052, 0.05, 0.015, 18).translate(W / 2 + 0.05, 0.075, 0));
  const profile = [[0, 0], [0.044, 0], [0.049, 0.02], [0.049, 0.25], [0.04, 0.29], [0.027, 0.31], [0, 0.31]].map(([r, y]) => new THREE.Vector2(r, y));
  put(bottle, new THREE.LatheGeometry(profile, 20).translate(W / 2 + 0.05, 0.08, 0));
  put(rubber, new THREE.CylinderGeometry(0.031, 0.031, 0.04, 16).translate(W / 2 + 0.05, 0.41, 0));
  put(accent, new THREE.TorusGeometry(0.017, 0.005, 6, 12).translate(W / 2 + 0.05, 0.445, 0));

  // Shoulder strap hanging down the back.
  put(trim, strap([[-W / 2 - 0.01, H - 0.06, -0.13], [-W / 2 - 0.03, 0.2, -D / 2 - 0.02], [0, 0.06, -D / 2 - 0.08], [W / 2 + 0.03, 0.2, -D / 2 - 0.02], [W / 2 + 0.01, H - 0.06, -0.13]], 0.045, 0.01));
  for (const s of [-1, 1]) {
    put(metal, new THREE.TorusGeometry(0.018, 0.005, 6, 12).rotateY(Math.PI / 2).translate(s * (W / 2 + 0.012), H - 0.05, -0.13));
    put(trim, box(0.02, 0.07, 0.045, 0.006, s * (W / 2 + 0.008), H - 0.1, -0.13));
  }

  for (const [m, list] of parts) {
    const mesh3 = new THREE.Mesh(merge(list), m);
    mesh3.castShadow = shadows;
    mesh3.receiveShadow = shadows;
    bag.add(mesh3);
  }
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.049), label);
  logo.position.set(0, 0.125, D / 2 + 0.062);
  bag.add(logo);

  const geometries = new Map<DiscType, THREE.BufferGeometry>();
  const canvases: HTMLCanvasElement[] = [];
  let stability: Stability = "stock";
  // Discs stand in the main compartment with the fastest at the back.
  const main = [...DISCS].reverse();
  const discs = DISCS.map((disc, i) => {
    let geometry = geometries.get(disc.type);
    if (!geometry) geometries.set(disc.type, geometry = bagDiscGeometry(disc.type));
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    paintBagDisc(c, disc, stability, i);
    canvases.push(c);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const material = new THREE.MeshStandardMaterial({ map, roughness: disc.type === "Putter" ? 0.7 : 0.45, metalness: 0, envMap: env, envMapIntensity: 0.15 });
    const d: BagDisc = new THREE.Mesh(geometry, material);
    d.castShadow = shadows;
    d.receiveShadow = shadows;
    const slot = main.indexOf(disc);
    d.position.set(((slot % 3) - 1) * 0.012, 0.12 + BAG_DISC_RADIUS + (9 - slot) * 0.008 + (slot % 2) * 0.01, -0.15 + slot * 0.033);
    d.rotation.set(Math.PI / 2 - 0.08 - (9 - slot) * 0.01, 0, 0);
    d.userData = { baseY: d.position.y, home: d.position.clone(), homeQ: d.quaternion.clone(), discId: disc.id };
    bag.add(d);
    return d;
  });
  bag.userData.discs = discs;

  return {
    discs,
    setStability(next: Stability) {
      if (next === stability) return;
      stability = next;
      discs.forEach((d, i) => { paintBagDisc(canvases[i], DISCS[i], next, i); d.material.map!.needsUpdate = true; });
    },
    dispose() {
      for (const t of [env, bump, ...Object.values(maps)]) t.dispose();
      for (const d of discs) d.material.map?.dispose();
    },
  };
}
