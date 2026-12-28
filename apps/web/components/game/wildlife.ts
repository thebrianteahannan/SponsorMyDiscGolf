import * as THREE from "three";
import { hashString, inWater, pointAlong, randomGenerator, type Hole, type Point, type Tree } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";
import { treeShape } from "@/lib/game/treeCollision";

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);

export type Animal = { kind: "bird" | "squirrel"; index: number; body: THREE.Group; wings?: THREE.Mesh[]; tail?: THREE.Group; color: string };

export function createWildlife(scene: THREE.Scene, hole: Hole, shadows: boolean) {
  const rand = randomGenerator(hashString(hole.id) + 7);
  const group = new THREE.Group();
  group.name = "wildlife";
  scene.add(group);
  const geometries: THREE.BufferGeometry[] = [];
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const mat = (color: string) => {
    let m = materials.get(color);
    if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }); materials.set(color, m); }
    return m;
  };
  const ball = new THREE.SphereGeometry(1, 10, 8);
  geometries.push(ball);
  const blob = (parent: THREE.Object3D, color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const m = new THREE.Mesh(ball, mat(color));
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = shadows;
    parent.add(m);
    return m;
  };

  const wingShape = new THREE.BufferGeometry();
  wingShape.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.12, 0, 0, 0.12, 0.45, 0, 0.05], 3));
  wingShape.computeVertexNormals();
  geometries.push(wingShape);

  const birds = Array.from({ length: 5 }, (_, i) => {
    const body = new THREE.Group();
    const color = ["#3b4a5c", "#7a4b2a", "#b23a2e", "#2f3a44", "#4f6d8a"][i];
    blob(body, color, 0, 0, 0, 0.09, 0.08, 0.2);
    blob(body, color, 0, 0.04, -0.18, 0.07, 0.07, 0.07);
    const wings = [-1, 1].map((side) => {
      const w = new THREE.Mesh(wingShape, mat(color));
      w.scale.x = side;
      body.add(w);
      return w;
    });
    body.scale.setScalar(1.8);
    group.add(body);
    const along = pointAlong(hole.path, 0.15 + (i / 5) * 0.8);
    return { body, wings, color, center: along, radius: 10 + rand() * 14, height: i % 2 ? 3.5 + rand() * 2 : 7 + rand() * 6, speed: (0.18 + rand() * 0.15) * (i % 2 ? 1 : -1), phase: rand() * 6 };
  });

  const candidates = hole.trees.filter((t) => t.scale > 0.6 && !hole.water.some((w) => inWater(t, w, 3)));
  const squirrels: { fur: string; body: THREE.Group; tail: THREE.Group; tree: Tree; toward: Point; from: Point; to: Point; t: number; wait: number; climb: number; mode: "run" | "sit" | "climb" }[] = [];
  const near = (tree: Tree, toward: Point): Point => {
    const a = Math.atan2(toward.z - tree.z, toward.x - tree.x) + (rand() - 0.5) * 1.8;
    const r = Math.min(Math.hypot(toward.x - tree.x, toward.z - tree.z), 2 + rand() * 6);
    const p = { x: tree.x + Math.cos(a) * r, z: tree.z + Math.sin(a) * r };
    return hole.water.some((w) => inWater(p, w, 0.5)) ? { x: tree.x + 1, z: tree.z } : p;
  };
  // Keep squirrels along the fairway edges where the player can see them.
  for (let i = 0; i < 6 && candidates.length; i++) {
    const along = pointAlong(hole.path, 0.05 + i * 0.15 + rand() * 0.04);
    const side = i % 2 ? 1 : -1;
    const edge = { x: along.x + Math.cos(along.heading) * side * hole.fairwayWidth / 2, z: along.z - Math.sin(along.heading) * side * hole.fairwayWidth / 2 };
    const tree = candidates.reduce((best, t) => Math.hypot(t.x - edge.x, t.z - edge.z) < Math.hypot(best.x - edge.x, best.z - edge.z) ? t : best);
    if (squirrels.some((s) => s.tree === tree)) continue;
    const body = new THREE.Group();
    const fur = i % 2 ? "#8a6a4f" : "#8d8a86";
    blob(body, fur, 0, 0.12, 0, 0.09, 0.1, 0.16);
    blob(body, fur, 0, 0.2, -0.15, 0.075, 0.075, 0.08);
    blob(body, "#e6dccf", 0, 0.1, -0.06, 0.07, 0.07, 0.1);
    for (const s of [-1, 1]) {
      blob(body, fur, s * 0.04, 0.28, -0.14, 0.02, 0.035, 0.015);
      blob(body, "#111111", s * 0.045, 0.22, -0.21, 0.012, 0.012, 0.012);
    }
    const tail = new THREE.Group();
    tail.position.set(0, 0.12, 0.14);
    blob(tail, fur, 0, 0.12, 0.08, 0.07, 0.17, 0.08);
    blob(tail, fur, 0, 0.27, 0.04, 0.07, 0.07, 0.08);
    body.add(tail);
    body.scale.setScalar(2.2);
    group.add(body);
    const start = near(tree, along);
    squirrels.push({ fur, body, tail, tree, toward: along, from: start, to: start, t: 1, wait: rand() * 2, climb: 0, mode: "sit" });
  }

  let held: THREE.Group | null = null;
  let clock = 0;
  const animals: Animal[] = [
    ...birds.map((b, index): Animal => ({ kind: "bird", index, body: b.body, wings: b.wings, color: b.color })),
    ...squirrels.map((q, index): Animal => ({ kind: "squirrel", index, body: q.body, tail: q.tail, color: q.fur })),
  ];
  const birdAt = (b: (typeof birds)[number], ahead: number) => {
    const phase = b.phase + ahead * b.speed;
    return {
      x: b.center.x + Math.cos(phase) * b.radius,
      y: terrainHeight(hole, b.center) + b.height + Math.sin((clock + ahead) * 0.7 + b.radius) * 1.2,
      z: b.center.z + Math.sin(phase) * b.radius,
    };
  };

  return {
    animals,
    visible: () => group.visible,
    /** Where an animal's body center is expected to be after `ahead` seconds. */
    predict(a: Animal, ahead: number) {
      if (a.kind === "bird") return birdAt(birds[a.index], ahead);
      const q = squirrels[a.index];
      if (q.mode === "run") {
        const dist = Math.hypot(q.to.x - q.from.x, q.to.z - q.from.z) || 1;
        const t = Math.min(1, q.t + ahead * 3.5 / dist);
        const p = { x: q.from.x + (q.to.x - q.from.x) * t, z: q.from.z + (q.to.z - q.from.z) * t };
        return { ...p, y: terrainHeight(hole, p) + 0.35 };
      }
      return { x: q.body.position.x, y: q.body.position.y + 0.35, z: -q.body.position.z };
    },
    hold(a: Animal) { held = a.body; },
    release(a: Animal) {
      if (held !== a.body) return;
      held = null;
      a.body.visible = true;
      a.body.scale.setScalar(a.kind === "bird" ? 1.8 : 2.2);
      if (a.kind === "bird") {
        const b = birds[a.index];
        b.phase = Math.atan2(-a.body.position.z - b.center.z, a.body.position.x - b.center.x);
      }
      if (a.kind === "squirrel") {
        const q = squirrels[a.index];
        const p = { x: a.body.position.x, z: -a.body.position.z };
        const ok = !hole.water.some((w) => inWater(p, w, 0.5));
        q.from = q.to = ok ? p : near(q.tree, q.toward);
        q.mode = "sit"; q.t = 1; q.wait = 1; q.climb = 0;
      }
    },
    update(delta: number, time: number, hiding: boolean) {
      clock = time;
      group.visible = !hiding || held !== null;
      if (!group.visible) return;
      for (const b of birds) {
        if (b.body === held) continue;
        b.phase += delta * b.speed;
        const x = b.center.x + Math.cos(b.phase) * b.radius;
        const z = b.center.z + Math.sin(b.phase) * b.radius;
        const y = terrainHeight(hole, b.center) + b.height + Math.sin(time * 0.7 + b.radius) * 1.2;
        b.body.position.copy(vec(x, y, z));
        const dir = Math.sign(b.speed);
        const hx = -Math.sin(b.phase) * dir, hz = Math.cos(b.phase) * dir;
        b.body.rotation.set(0, Math.atan2(-hx, hz), dir * 0.3, "YXZ");
        const glide = Math.sin(time * 0.5 + b.radius) > 0.4;
        const flap = glide ? 0.1 : Math.sin(time * 14 + b.radius) * 0.7;
        b.wings[0].rotation.z = -flap;
        b.wings[1].rotation.z = flap;
      }
      for (const s of squirrels) {
        if (s.body === held) continue;
        s.tail.rotation.x = Math.sin(time * 6 + s.tree.x) * 0.15;
        const shape = treeShape(s.tree.scale, s.tree.pine, s.tree);
        if (s.mode === "climb") {
          s.climb += delta;
          const up = Math.min(1, s.climb / 1.2) * (1 - Math.max(0, Math.min(1, (s.climb - 4) / 1.2)));
          const dx = s.from.x - s.tree.x, dz = s.from.z - s.tree.z, d = Math.hypot(dx, dz) || 1;
          const r = shape.trunk + 0.12;
          const p = { x: s.tree.x + dx / d * r, z: s.tree.z + dz / d * r };
          s.body.position.copy(vec(p.x, terrainHeight(hole, p) + up * Math.min(2.5, shape.canopyY * 0.6), p.z));
          s.body.rotation.set(s.climb < 4 ? Math.PI / 2 : -Math.PI / 2, Math.atan2(dx, -dz), 0, "YXZ");
          if (s.climb > 5.2) { s.mode = "sit"; s.from = s.to = { x: s.tree.x + dx / d * (r + 0.4), z: s.tree.z + dz / d * (r + 0.4) }; s.t = 1; s.wait = 1; }
          continue;
        }
        if (s.mode === "sit") {
          s.wait -= delta;
          s.body.position.copy(vec(s.to.x, terrainHeight(hole, s.to), s.to.z));
          s.body.rotation.set(0.5, s.body.rotation.y, 0, "YXZ");
          if (s.wait <= 0) {
            s.from = s.to;
            if (rand() < 0.3) { s.mode = "climb"; s.climb = 0; continue; }
            s.to = near(s.tree, s.toward);
            s.t = 0;
            s.mode = "run";
          }
          continue;
        }
        const dist = Math.hypot(s.to.x - s.from.x, s.to.z - s.from.z) || 1;
        s.t = Math.min(1, s.t + delta * 3.5 / dist);
        const p = { x: s.from.x + (s.to.x - s.from.x) * s.t, z: s.from.z + (s.to.z - s.from.z) * s.t };
        const hop = Math.abs(Math.sin(time * 14)) * 0.08;
        s.body.position.copy(vec(p.x, terrainHeight(hole, p) + hop, p.z));
        s.body.rotation.set(0, Math.atan2(-(s.to.x - s.from.x), s.to.z - s.from.z), 0, "YXZ");
        if (s.t >= 1) { s.mode = "sit"; s.wait = 1 + rand() * 3; }
      }
    },
    dispose() {
      scene.remove(group);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
