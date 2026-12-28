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
  add(species.color, 0, 0.028 + neck * 0.1, -0.12 - neck * 0.1, 0.034, 0.034, 0.04 + neck * 0.1);
  add(species.id === "chickadee" || species.id === "jay" ? "#f4f1ea" : species.color, 0, 0.05 + neck * 0.12, -0.18 - neck * 0.12, 0.038, 0.036, 0.04);
  if (species.id === "chickadee" || species.id === "cardinal") add("#1a1a1a", 0, 0.078 + neck * 0.12, -0.18 - neck * 0.12, 0.03, 0.016, 0.03);
  if (species.id === "osprey") add("#f7f4ee", 0, 0.055, -0.18, 0.036, 0.03, 0.04);
  const beakGeo = new THREE.ConeGeometry(species.id === "hawk" || species.id === "osprey" ? 0.01 : 0.012, species.id === "heron" ? 0.12 : 0.065, 8);
  extras.push(beakGeo);
  const beak = new THREE.Mesh(beakGeo, mat(species.accent));
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, 0.042 + neck * 0.12, -0.24 - neck * 0.14);
  beak.castShadow = shadows;
  body.add(beak);
  add("#f7f4ee", -0.026, 0.058 + neck * 0.12, -0.2 - neck * 0.12, 0.012, 0.012, 0.012);
  add("#f7f4ee", 0.026, 0.058 + neck * 0.12, -0.2 - neck * 0.12, 0.012, 0.012, 0.012);
  add("#111111", -0.028, 0.058 + neck * 0.12, -0.208 - neck * 0.12, 0.007, 0.007, 0.007);
  add("#111111", 0.028, 0.058 + neck * 0.12, -0.208 - neck * 0.12, 0.007, 0.007, 0.007);
  if (species.id === "cardinal" || species.id === "jay" || species.id === "scrubjay") add(species.color, 0, 0.1, -0.16, 0.016, 0.05, 0.028);
  const tail = new THREE.Mesh(tailGeo, mat(species.id === "magpie" ? "#f4f6f8" : species.color));
  tail.position.set(0, 0.005, 0.1);
  tail.rotation.x = 0.18;
  tail.castShadow = shadows;
  body.add(tail);
  const wings = [-1, 1].map((side) => {
    const wing = new THREE.Group();
    wing.position.set(side * 0.04, 0.01, -0.01);
    const inner = new THREE.Mesh(wingGeo, mat(species.id === "gull" ? "#d5dee6" : species.color));
    inner.scale.x = side;
    inner.castShadow = shadows;
    const tip = new THREE.Mesh(wingGeo, mat(species.id === "gull" || species.id === "osprey" || species.id === "magpie" ? "#1c1f24" : species.belly));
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

export function makeGround(species: GroundSpecies, mat: Mat, shadows: boolean, ball: THREE.BufferGeometry) {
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
