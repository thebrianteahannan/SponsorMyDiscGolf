import * as THREE from "three";
import type { BirdSpecies, GroundSpecies } from "@/lib/game/fauna";

type Mat = (color: string) => THREE.MeshStandardMaterial;

function meshFrom(positions: number[], indices: number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function birdWingGeometry() {
  const stations = [
    [0, -0.13, 0.11],
    [0.16, -0.12, 0.15],
    [0.32, -0.07, 0.16],
    [0.46, 0.0, 0.12],
    [0.6, 0.04, 0.08],
  ];
  const positions: number[] = [];
  const indices: number[] = [];
  const thick = 0.012;
  for (const [x, lead, trail] of stations) {
    positions.push(x, thick, lead, x, thick, trail, x, -thick, lead, x, -thick, trail);
  }
  for (let i = 0; i < stations.length - 1; i++) {
    const a = i * 4, b = a + 4;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
    indices.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
    indices.push(a, a + 2, b, b, a + 2, b + 2);
    indices.push(a + 1, b + 1, a + 3, b + 1, b + 3, a + 3);
  }
  for (let i = 1; i < stations.length - 1; i++) {
    const [x, , trail] = stations[i];
    const base = positions.length / 3;
    positions.push(x - 0.02, 0, trail - 0.01, x + 0.03, 0, trail + 0.035, x + 0.045, 0, trail - 0.005);
    indices.push(base, base + 1, base + 2);
  }
  return meshFrom(positions, indices);
}

export function birdTailGeometry() {
  return meshFrom([
    -0.015, 0.006, 0.02, 0.015, 0.006, 0.02, 0.045, 0.004, 0.2, -0.045, 0.004, 0.18,
    -0.015, -0.006, 0.02, 0.015, -0.006, 0.02, 0.045, -0.004, 0.2, -0.045, -0.004, 0.18,
  ], [
    0, 1, 2, 0, 2, 3,
    4, 6, 5, 4, 7, 6,
    0, 4, 1, 1, 4, 5,
    3, 2, 7, 2, 6, 7,
  ]);
}

type Marks = { head?: string; cap?: string; mask?: string; cheek?: string; vent?: string; crest?: boolean; wing?: string; tip?: string; tail?: string; bill?: number };

/** Markings that tell species apart, where they differ from the main body color. */
const MARKS: Record<string, Marks> = {
  cardinal: { crest: true, mask: "#1a1a1a" },
  jay: { head: "#f4f1ea", cap: "#3d6ea8", crest: true },
  stellers: { head: "#1b1e26", crest: true },
  chickadee: { head: "#f4f1ea", cap: "#1a1a1a" },
  robin: { head: "#2f2b29", tip: "#4a433e" },
  eurobin: { mask: "#d9672e", tip: "#6b5d4a" },
  goldfinch: { cap: "#1a1a1a", wing: "#1f1f1f", tip: "#1f1f1f", tail: "#1f1f1f" },
  osprey: { head: "#f7f4ee", tip: "#1c1f24" },
  hawk: { tail: "#b5532c" },
  heron: { head: "#f1f2f0", cap: "#1f2430", bill: 0.12 },
  ibis: { mask: "#e07a5a", tip: "#1a1a1a", bill: 0.12 },
  anhinga: { bill: 0.12 },
  duck: { head: "#1f6b3a", cheek: "#f4f1ea", wing: "#2a4f7a", tip: "#1c3a28", bill: 0.05 },
  goose: { head: "#17181a", cheek: "#f4f1ea", tail: "#17181a" },
  gull: { wing: "#b9c3cc", tip: "#1c1f24" },
  laughinggull: { head: "#23262b", wing: "#6d757d", tip: "#1c1f24" },
  westgull: { wing: "#4f5760", tip: "#1c1f24" },
  magpie: { wing: "#1d3a5a", tip: "#f4f6f8", tail: "#17303a" },
  eumagpie: { wing: "#1d3a5a", tip: "#f4f6f8", tail: "#17303a" },
  woodpecker: { head: "#d9c7a6", cap: "#c4232c", wing: "#3b3936" },
  gswood: { cheek: "#f4f1ea", vent: "#c4232c" },
  woodpigeon: { cheek: "#f4f1ea", tip: "#4a5058" },
  wren: { cap: "#5f432b" },
};

export function makeBird(species: BirdSpecies, mat: Mat, shadows: boolean, ball: THREE.BufferGeometry, wingGeo: THREE.BufferGeometry, tailGeo: THREE.BufferGeometry) {
  const body = new THREE.Group();
  const extras: THREE.BufferGeometry[] = [];
  const add = (color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, parent: THREE.Object3D = body) => {
    const mesh = new THREE.Mesh(ball, mat(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = shadows;
    parent.add(mesh);
    return mesh;
  };
  const torso = new THREE.CapsuleGeometry(0.048, 0.12, 4, 10);
  torso.rotateX(Math.PI / 2);
  extras.push(torso);
  const breast = new THREE.Mesh(torso, mat(species.color));
  breast.castShadow = shadows;
  body.add(breast);
  add(species.belly, 0, -0.028, 0.01, 0.04, 0.032, 0.09);
  const neck = species.neck;
  const marks = MARKS[species.id] ?? {};
  add(species.id === "goose" ? marks.head! : species.color, 0, 0.028 + neck * 0.1, -0.12 - neck * 0.1, 0.034, 0.034, 0.04 + neck * 0.1);
  add(marks.head ?? species.color, 0, 0.05 + neck * 0.12, -0.18 - neck * 0.12, 0.038, 0.036, 0.04);
  if (marks.cap) add(marks.cap, 0, 0.078 + neck * 0.12, -0.18 - neck * 0.12, 0.03, 0.016, 0.03);
  if (marks.mask) add(marks.mask, 0, 0.043 + neck * 0.12, -0.202 - neck * 0.12, 0.03, 0.026, 0.026);
  if (marks.cheek) for (const side of [-1, 1]) add(marks.cheek, side * 0.026, 0.038 + neck * 0.12, -0.172 - neck * 0.12, 0.016, 0.018, 0.02);
  if (marks.vent) add(marks.vent, 0, -0.026, 0.1, 0.032, 0.026, 0.035);
  const beakGeo = new THREE.ConeGeometry(species.id === "hawk" || species.id === "osprey" ? 0.01 : 0.012, marks.bill ?? 0.065, 8);
  extras.push(beakGeo);
  const beak = new THREE.Mesh(beakGeo, mat(species.accent));
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, 0.042 + neck * 0.12, -0.24 - neck * 0.14 - ((marks.bill ?? 0.065) - 0.065) / 2);
  beak.castShadow = shadows;
  body.add(beak);
  add("#f7f4ee", -0.026, 0.058 + neck * 0.12, -0.2 - neck * 0.12, 0.012, 0.012, 0.012);
  add("#f7f4ee", 0.026, 0.058 + neck * 0.12, -0.2 - neck * 0.12, 0.012, 0.012, 0.012);
  add("#111111", -0.028, 0.058 + neck * 0.12, -0.208 - neck * 0.12, 0.007, 0.007, 0.007);
  add("#111111", 0.028, 0.058 + neck * 0.12, -0.208 - neck * 0.12, 0.007, 0.007, 0.007);
  if (marks.crest) add(marks.cap ?? marks.head ?? species.color, 0, 0.1, -0.16, 0.016, 0.05, 0.028);
  const tail = new THREE.Mesh(tailGeo, mat(marks.tail ?? species.color));
  tail.position.set(0, 0.005, 0.1);
  tail.rotation.x = 0.18;
  tail.castShadow = shadows;
  body.add(tail);
  const wings = [-1, 1].map((side) => {
    const wing = new THREE.Group();
    wing.position.set(side * 0.04, 0.01, -0.01);
    const inner = new THREE.Mesh(wingGeo, mat(marks.wing ?? species.color));
    inner.scale.x = side;
    inner.castShadow = shadows;
    const tip = new THREE.Mesh(wingGeo, mat(marks.tip ?? species.belly));
    tip.position.set(side * 0.2, -0.004, 0);
    tip.rotation.y = side * 0.28;
    tip.scale.set(side * 0.62, 1, 0.7);
    wing.add(inner, tip);
    wing.scale.set(species.span, 1, species.span * 0.92);
    body.add(wing);
    return wing;
  });
  if (species.neck > 0.5) {
    add(species.accent, -0.028, -0.18, 0.04, 0.01, 0.16, 0.01);
    add(species.accent, 0.028, -0.18, 0.04, 0.01, 0.16, 0.01);
  }
  body.scale.setScalar(1.9 * species.size);
  return { body, wings, extras };
}

function addBall(body: THREE.Group, mat: Mat, shadows: boolean, ball: THREE.BufferGeometry, color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, parent: THREE.Object3D = body) {
  const mesh = new THREE.Mesh(ball, mat(color));
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.castShadow = shadows;
  parent.add(mesh);
  return mesh;
}

function makeSnake(species: GroundSpecies, mat: Mat, shadows: boolean, ball: THREE.BufferGeometry) {
  const body = new THREE.Group();
  const add = (color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, parent?: THREE.Object3D) => addBall(body, mat, shadows, ball, color, x, y, z, sx, sy, sz, parent);
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const seg = add(i % 2 ? species.belly : species.fur, 0, 0.04, -0.28 + i * 0.08, 0.04 - t * 0.016, 0.03, 0.05);
    seg.userData.seg = i;
  }
  add(species.fur, 0, 0.05, -0.34, 0.042, 0.032, 0.05);
  add("#f4f1ea", -0.02, 0.068, -0.37, 0.01, 0.01, 0.01);
  add("#f4f1ea", 0.02, 0.068, -0.37, 0.01, 0.01, 0.01);
  add("#111111", -0.022, 0.068, -0.378, 0.005, 0.005, 0.005);
  add("#111111", 0.022, 0.068, -0.378, 0.005, 0.005, 0.005);
  const tail = new THREE.Group();
  tail.position.set(0, 0.03, 0.38);
  body.add(tail);
  body.scale.setScalar(1.85 * species.size);
  return { body, tail, legs: [] as THREE.Object3D[], extras: [] as THREE.BufferGeometry[] };
}

function makeGator(species: GroundSpecies, mat: Mat, shadows: boolean, ball: THREE.BufferGeometry) {
  const body = new THREE.Group();
  const extras: THREE.BufferGeometry[] = [];
  const add = (color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, parent?: THREE.Object3D) => addBall(body, mat, shadows, ball, color, x, y, z, sx, sy, sz, parent);
  const torso = new THREE.CapsuleGeometry(0.07, 0.28, 4, 10);
  torso.rotateX(Math.PI / 2);
  extras.push(torso);
  const trunk = new THREE.Mesh(torso, mat(species.fur));
  trunk.position.set(0, 0.08, 0.02);
  trunk.castShadow = shadows;
  body.add(trunk);
  add(species.belly, 0, 0.045, 0.01, 0.05, 0.03, 0.16);
  add(species.fur, 0, 0.07, -0.24, 0.045, 0.035, 0.1);
  add(species.fur, 0, 0.055, -0.36, 0.032, 0.022, 0.07);
  add(species.belly, 0, 0.042, -0.36, 0.024, 0.012, 0.06);
  for (const side of [-1, 1]) {
    add("#d9d2a8", side * 0.028, 0.1, -0.22, 0.012, 0.012, 0.012);
    add("#111111", side * 0.03, 0.104, -0.228, 0.006, 0.006, 0.006);
  }
  for (let i = 0; i < 5; i++) add("#2c3424", 0, 0.12, -0.08 + i * 0.06, 0.018, 0.016, 0.02);
  const legs: THREE.Object3D[] = [];
  for (const [x, z] of [[-0.07, -0.08], [0.07, -0.08], [-0.07, 0.12], [0.07, 0.12]] as const) {
    const leg = new THREE.Group();
    leg.position.set(x, 0.05, z);
    add(species.fur, 0, -0.02, 0, 0.02, 0.025, 0.03, leg);
    add(species.belly, sideFoot(x), -0.04, -0.02, 0.022, 0.01, 0.03, leg);
    body.add(leg);
    legs.push(leg);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.06, 0.22);
  add(species.fur, 0, 0, 0.1, 0.04, 0.03, 0.12, tail);
  add(species.fur, 0, 0.005, 0.24, 0.025, 0.02, 0.1, tail);
  body.add(tail);
  body.scale.setScalar(1.85 * species.size);
  return { body, tail, legs, extras };
}

const sideFoot = (x: number) => x < 0 ? -0.01 : 0.01;

function tube(points: [number, number, number][], radii: [number, number][], mat: THREE.Material, shadows: boolean, parent: THREE.Object3D, extras: THREE.BufferGeometry[]) {
  const radial = 12;
  const pos: number[] = [];
  const idx: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)], next = points[Math.min(points.length - 1, i + 1)];
    const dir = new THREE.Vector3(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]).normalize();
    const side = new THREE.Vector3().crossVectors(dir, Math.abs(dir.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : up).normalize();
    const lift = new THREE.Vector3().crossVectors(side, dir).normalize();
    for (let k = 0; k <= radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const c = Math.cos(a) * radii[i][0], s = Math.sin(a) * radii[i][1];
      pos.push(points[i][0] + side.x * c + lift.x * s, points[i][1] + side.y * c + lift.y * s, points[i][2] + side.z * c + lift.z * s);
    }
  }
  const stride = radial + 1;
  for (let i = 0; i < points.length - 1; i++) {
    for (let k = 0; k < radial; k++) {
      const a = i * stride + k, b = a + stride;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const start = pos.length / 3;
  pos.push(points[0][0], points[0][1], points[0][2]);
  const end = start + 1;
  const tip = points[points.length - 1];
  pos.push(tip[0], tip[1], tip[2]);
  const last = (points.length - 1) * stride;
  for (let k = 0; k < radial; k++) {
    idx.push(start, k, k + 1);
    idx.push(end, last + k + 1, last + k);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  extras.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = shadows;
  parent.add(mesh);
  return mesh;
}

/** White-tailed deer at real size, in meters. Shoulder is about 0.95 m. */
function makeDeer(species: GroundSpecies, mat: Mat, shadows: boolean, ball: THREE.BufferGeometry) {
  const body = new THREE.Group();
  body.name = "deer";
  const extras: THREE.BufferGeometry[] = [];
  const add = (color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, parent: THREE.Object3D = body) => addBall(body, mat, shadows, ball, color, x, y, z, sx, sy, sz, parent);
  const coat = species.fur, pale = species.belly, dark = "#5a4030", hoof = "#2a221c", bone = "#cbb892";
  const antler = mat(bone);
  const hide = mat(coat), light = mat(pale), shin = mat(dark);

  tube([
    [0, 0.68, -0.46], [0, 0.74, -0.3], [0, 0.73, -0.08], [0, 0.74, 0.16], [0, 0.76, 0.34], [0, 0.75, 0.44], [0, 0.72, 0.5],
  ], [[0.08, 0.11], [0.14, 0.22], [0.15, 0.18], [0.142, 0.165], [0.148, 0.175], [0.11, 0.13], [0.05, 0.06]], hide, shadows, body, extras);
  tube([[0, 0.58, -0.16], [0, 0.57, 0.08], [0, 0.6, 0.28]], [[0.07, 0.035], [0.08, 0.04], [0.06, 0.03]], light, shadows, body, extras);

  const neck = new THREE.Group();
  neck.name = "deer-neck";
  neck.position.set(0, 0.8, -0.32);
  neck.rotation.x = -0.38;
  body.add(neck);
  tube([[0, -0.02, 0.02], [0, 0.1, -0.02], [0, 0.22, -0.05], [0, 0.36, -0.07]], [[0.078, 0.082], [0.062, 0.066], [0.05, 0.054], [0.042, 0.046]], hide, shadows, neck, extras);
  tube([[0, 0.04, -0.055], [0, 0.2, -0.085], [0, 0.32, -0.095]], [[0.03, 0.018], [0.026, 0.016], [0.02, 0.014]], light, shadows, neck, extras);

  const head = new THREE.Group();
  head.position.set(0, 0.36, -0.07);
  head.rotation.x = 0.36;
  neck.add(head);
  tube([[0, 0.03, 0.04], [0, 0.036, -0.01], [0, 0.02, -0.07], [0, 0.004, -0.13], [0, -0.004, -0.175]], [[0.05, 0.052], [0.062, 0.06], [0.046, 0.042], [0.032, 0.028], [0.02, 0.018]], hide, shadows, head, extras);
  add(pale, 0, -0.014, -0.12, 0.02, 0.012, 0.035, head);
  add("#1a1410", 0, -0.002, -0.18, 0.017, 0.012, 0.011, head);
  for (const side of [-1, 1]) {
    add("#3a281c", side * 0.05, 0.03, -0.03, 0.011, 0.009, 0.008, head);
    add("#0d0a08", side * 0.056, 0.03, -0.034, 0.006, 0.006, 0.005, head);
    add("#f4efe8", side * 0.058, 0.034, -0.032, 0.0025, 0.0025, 0.002, head);
    tube([[side * 0.036, 0.044, 0.008], [side * 0.085, 0.078, 0.028], [side * 0.13, 0.095, 0.042], [side * 0.165, 0.088, 0.052]], [[0.012, 0.024], [0.018, 0.04], [0.014, 0.032], [0.004, 0.012]], hide, shadows, head, extras);
    tube([[side * 0.05, 0.05, 0.018], [side * 0.095, 0.074, 0.038], [side * 0.125, 0.08, 0.048]], [[0.006, 0.014], [0.008, 0.02], [0.004, 0.01]], mat("#d2a898"), shadows, head, extras);
    tube([[side * 0.02, 0.07, 0.0], [side * 0.032, 0.15, 0.04], [side * 0.04, 0.24, 0.075]], [[0.011, 0.011], [0.008, 0.008], [0.0045, 0.0045]], antler, shadows, head, extras);
    tube([[side * 0.022, 0.085, -0.002], [side * 0.028, 0.13, -0.035]], [[0.006, 0.006], [0.0035, 0.0035]], antler, shadows, head, extras);
    tube([[side * 0.032, 0.155, 0.038], [side * 0.038, 0.22, 0.01]], [[0.006, 0.006], [0.0035, 0.0035]], antler, shadows, head, extras);
  }

  const legs: THREE.Object3D[] = [];
  for (const [x, z, hip, hind] of [[-0.07, -0.2, 0.6, 0], [0.07, -0.2, 0.6, 0], [-0.08, 0.28, 0.64, 1], [0.08, 0.28, 0.64, 1]] as const) {
    const limb = new THREE.Group();
    limb.position.set(x, hip, z);
    const path: [number, number, number][] = hind
      ? [[0, 0.03, 0.02], [0, -0.2, 0.055], [0, -0.4, -0.045], [0, -hip + 0.04, -0.01]]
      : [[0, 0.03, 0], [0, -0.26, 0.012], [0, -hip + 0.04, -0.008]];
    const thick: [number, number][] = hind
      ? [[0.055, 0.06], [0.04, 0.042], [0.022, 0.022], [0.016, 0.016]]
      : [[0.048, 0.05], [0.03, 0.032], [0.018, 0.018]];
    tube(path, thick, hide, shadows, limb, extras);
    tube([[0, -hip + 0.16, hind ? -0.03 : -0.004], [0, -hip + 0.04, hind ? -0.012 : -0.008]], [[0.017, 0.017], [0.015, 0.015]], shin, shadows, limb, extras);
    tube([[0, -hip + 0.05, hind ? -0.01 : -0.006], [0, -hip + 0.01, hind ? -0.02 : -0.016]], [[0.017, 0.018], [0.02, 0.026]], mat(hoof), shadows, limb, extras);
    body.add(limb);
    legs.push(limb);
  }

  const tail = new THREE.Group();
  tail.position.set(0, 0.8, 0.44);
  tail.rotation.x = 0.85;
  tube([[0, 0, 0], [0, -0.015, 0.07]], [[0.02, 0.018], [0.014, 0.012]], hide, shadows, tail, extras);
  tube([[0, -0.01, 0.015], [0, -0.028, 0.1]], [[0.024, 0.014], [0.02, 0.012]], mat("#f6f1e8"), shadows, tail, extras);
  body.add(tail);
  return { body, tail, legs, extras };
}

export function makeGround(species: GroundSpecies, mat: Mat, shadows: boolean, ball: THREE.BufferGeometry) {
  if (species.gait === "slither") return makeSnake(species, mat, shadows, ball);
  if (species.id === "gator") return makeGator(species, mat, shadows, ball);
  if (species.id === "deer") return makeDeer(species, mat, shadows, ball);
  const body = new THREE.Group();
  const extras: THREE.BufferGeometry[] = [];
  const add = (color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, parent: THREE.Object3D = body) => {
    const mesh = new THREE.Mesh(ball, mat(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = shadows;
    parent.add(mesh);
    return mesh;
  };
  const tall = species.gait === "walk" ? 0.34 : species.gait === "hop" ? 0.14 : 0.11;
  const torso = new THREE.CapsuleGeometry(species.gait === "walk" ? 0.09 : 0.07, species.gait === "walk" ? 0.16 : 0.1, 4, 10);
  torso.rotateX(Math.PI / 2);
  extras.push(torso);
  const trunk = new THREE.Mesh(torso, mat(species.fur));
  trunk.position.set(0, tall, 0.02);
  trunk.castShadow = shadows;
  body.add(trunk);
  add(species.belly, 0, tall - 0.035, -0.01, 0.05, 0.045, 0.08);
  if (species.gait !== "walk") {
    add(species.fur, -0.05, tall - 0.02, 0.06, 0.045, 0.05, 0.055);
    add(species.fur, 0.05, tall - 0.02, 0.06, 0.045, 0.05, 0.055);
  }
  add(species.fur, 0, tall + (species.gait === "walk" ? 0.16 : 0.07), -0.15, 0.055, 0.05, 0.06);
  add(species.belly, 0, tall + (species.gait === "walk" ? 0.14 : 0.05), -0.19, 0.03, 0.025, 0.035);
  add("#f4f1ea", -0.028, tall + (species.gait === "walk" ? 0.18 : 0.09), -0.19, 0.012, 0.012, 0.012);
  add("#f4f1ea", 0.028, tall + (species.gait === "walk" ? 0.18 : 0.09), -0.19, 0.012, 0.012, 0.012);
  add("#161616", -0.03, tall + (species.gait === "walk" ? 0.18 : 0.09), -0.198, 0.007, 0.007, 0.007);
  add("#161616", 0.03, tall + (species.gait === "walk" ? 0.18 : 0.09), -0.198, 0.007, 0.007, 0.007);
  add("#2a211c", 0, tall + (species.gait === "walk" ? 0.15 : 0.055), -0.23, 0.012, 0.01, 0.012);
  for (const side of [-1, 1]) {
    add(species.fur, side * 0.032, tall + (species.gait === "walk" ? 0.24 : 0.13), -0.13, 0.014, 0.018 + species.ears * 0.055, 0.01);
    add("#c9a090", side * 0.032, tall + (species.gait === "walk" ? 0.24 : 0.13), -0.136, 0.007, 0.012 + species.ears * 0.03, 0.006);
  }
  const legs: THREE.Object3D[] = [];
  const legAt = species.gait === "walk"
    ? [[-0.055, -0.08], [0.055, -0.08], [-0.055, 0.1], [0.055, 0.1]] as const
    : [[-0.04, -0.05], [0.04, -0.05], [-0.045, 0.08], [0.045, 0.08]] as const;
  for (const [x, z] of legAt) {
    const leg = new THREE.Group();
    leg.position.set(x, species.gait === "walk" ? 0.26 : tall - 0.02, z);
    add(species.fur, 0, species.gait === "walk" ? -0.12 : -0.05, 0, 0.018, species.gait === "walk" ? 0.13 : 0.055, 0.018, leg);
    add(species.belly, 0, species.gait === "walk" ? -0.24 : -0.1, -0.01, 0.02, 0.012, 0.028, leg);
    body.add(leg);
    legs.push(leg);
  }
  if (species.gait === "walk") {
    add(species.fur, 0, tall + 0.2, -0.08, 0.04, 0.14, 0.04);
    if (species.id === "deer") {
      add("#d9c7a2", -0.03, tall + 0.34, -0.12, 0.012, 0.07, 0.012);
      add("#d9c7a2", 0.03, tall + 0.34, -0.12, 0.012, 0.07, 0.012);
    }
  }
  const tail = new THREE.Group();
  tail.position.set(0, tall, 0.12);
  if (species.tail === "bush") {
    add(species.fur, 0, 0.06, 0.06, 0.04, 0.07, 0.045, tail);
    add(species.fur, 0, 0.16, 0.08, 0.05, 0.09, 0.05, tail);
    add(species.belly, 0, 0.26, 0.04, 0.04, 0.06, 0.04, tail);
    add(species.fur, 0, 0.32, -0.01, 0.032, 0.04, 0.03, tail);
  } else if (species.tail === "puff") add(species.belly, 0, 0.03, 0.05, 0.045, 0.045, 0.045, tail);
  else if (species.tail === "flag") add("#f7f4ee", 0, 0.05, 0.04, 0.028, 0.055, 0.02, tail);
  else add(species.fur, 0, 0.01, 0.1, 0.03, 0.025, 0.1, tail);
  body.add(tail);
  if (species.id === "chipmunk") {
    add("#3b2a1c", -0.028, tall + 0.03, 0.02, 0.01, 0.025, 0.11);
    add("#f3e6d2", 0, tall + 0.035, 0.02, 0.008, 0.02, 0.11);
    add("#3b2a1c", 0.028, tall + 0.03, 0.02, 0.01, 0.025, 0.11);
  }
  if (species.gait === "waddle") {
    add("#6f675c", 0, tall + 0.05, 0.02, 0.085, 0.055, 0.15);
    add("#8d8478", 0, tall + 0.07, -0.02, 0.07, 0.03, 0.04);
    add("#8d8478", 0, tall + 0.07, 0.06, 0.07, 0.03, 0.04);
  }
  body.scale.setScalar(1.85 * species.size);
  return { body, tail, legs, extras };
}
