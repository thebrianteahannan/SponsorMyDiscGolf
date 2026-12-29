import * as THREE from "three";
import { faunaFor, featuredPlace, loadCoursePlace, regionOf, type BirdSpecies, type GroundSpecies } from "@/lib/game/fauna";
import { hashString, inWater, pointAlong, randomGenerator, type Hole, type Point, type Tree } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";
import { treeShape } from "@/lib/game/treeCollision";
import { birdTailGeometry, birdWingGeometry, makeBird, makeGround } from "./wildlifeModels";

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);
const ease = (from: number, to: number, delta: number) => from + (to - from) * Math.min(1, delta * 6);

export type Animal = {
  kind: "bird" | "squirrel"; index: number; body: THREE.Group; wings?: THREE.Object3D[]; tail?: THREE.Group;
  color: string; size: number; lift: number; species: string;
  /** Bird species id and the point it circles. */
  id?: string; home?: Point; span?: number;
};

export function createWildlife(scene: THREE.Scene, hole: Hole, shadows: boolean) {
  const rand = randomGenerator(hashString(hole.id) + 7);
  const group = new THREE.Group();
  group.name = "wildlife";
  scene.add(group);
  const geometries: THREE.BufferGeometry[] = [];
  const materials = new Map<string, THREE.MeshStandardMaterial>();
  const mat = (color: string) => {
    let m = materials.get(color);
    if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.02, side: THREE.DoubleSide }); materials.set(color, m); }
    return m;
  };
  const ball = new THREE.SphereGeometry(1, 18, 14);
  const wingGeo = birdWingGeometry();
  const tailGeo = birdTailGeometry();
  geometries.push(ball, wingGeo, tailGeo);

  type Flyer = { body: THREE.Group; wings: THREE.Object3D[]; species: BirdSpecies; center: Point; radius: number; height: number; speed: number; phase: number; flap: number; bank: number };
  type Walker = { fur: string; body: THREE.Group; tail: THREE.Group; legs: THREE.Object3D[]; species: GroundSpecies; tree: Tree; toward: Point; from: Point; to: Point; t: number; wait: number; climb: number; mode: "run" | "sit" | "climb"; yaw: number };
  const birds: Flyer[] = [];
  const walkers: Walker[] = [];
  const animals: Animal[] = [];

  const candidates = hole.trees.filter((t) => t.scale > 0.6 && !hole.water.some((w) => inWater(t, w, 3)));
  const near = (tree: Tree, toward: Point): Point => {
    const a = Math.atan2(toward.z - tree.z, toward.x - tree.x) + (rand() - 0.5) * 1.8;
    const r = Math.min(Math.hypot(toward.x - tree.x, toward.z - tree.z), 2 + rand() * 6);
    const p = { x: tree.x + Math.cos(a) * r, z: tree.z + Math.sin(a) * r };
    return hole.water.some((w) => inWater(p, w, 0.5)) ? { x: tree.x + 1, z: tree.z } : p;
  };

  function spawn() {
    if (birds.length || walkers.length) return;
    const fauna = faunaFor(hole.id, place);
    fauna.birds.forEach((species, i) => {
      const made = makeBird(species, mat, shadows, ball, wingGeo, tailGeo);
      geometries.push(...made.extras);
      group.add(made.body);
      const along = pointAlong(hole.path, 0.12 + (i / fauna.birds.length) * 0.76);
      birds.push({
        body: made.body, wings: made.wings, species, center: along,
        radius: 9 + rand() * 12, height: species.height + rand() * 1.6,
        speed: (0.12 + rand() * 0.1) * (i % 2 ? 1 : -1), phase: rand() * 6, flap: rand() * 6, bank: 0,
      });
      animals.push({ kind: "bird", index: i, body: made.body, wings: made.wings, color: species.color, size: 1.9 * species.size, lift: 0, species: species.name, id: species.id, home: along, span: 2.4 * species.size * species.span });
    });
    const shore = (water: (typeof hole.water)[number]) => {
      const a = rand() * Math.PI * 2;
      const lx = Math.cos(a) * (water.rx + 1.3), lz = Math.sin(a) * (water.rz + 1.3);
      const c = Math.cos(water.rotation), s = Math.sin(water.rotation);
      return { x: water.x + lx * c + lz * s, z: water.z - lx * s + lz * c };
    };
    fauna.ground.forEach((species, i) => {
      const waterside = (species.id === "gator" || species.id === "snake") && hole.water.length > 0;
      if (!candidates.length && !waterside) return;
      const along = pointAlong(hole.path, 0.08 + i * 0.16 + rand() * 0.05);
      const side = i % 2 ? 1 : -1;
      const edge = { x: along.x + Math.cos(along.heading) * side * hole.fairwayWidth / 2, z: along.z - Math.sin(along.heading) * side * hole.fairwayWidth / 2 };
      const tree = candidates.length ? candidates.reduce((best, t) => Math.hypot(t.x - edge.x, t.z - edge.z) < Math.hypot(best.x - edge.x, best.z - edge.z) ? t : best) : { x: edge.x, z: edge.z, scale: 1, pine: false };
      const made = makeGround(species, mat, shadows, ball);
      geometries.push(...made.extras);
      group.add(made.body);
      const start = waterside ? shore(hole.water[i % hole.water.length]) : near(tree, along);
      const home = waterside ? { ...tree, x: start.x, z: start.z } : tree;
      walkers.push({ fur: species.fur, body: made.body, tail: made.tail, legs: made.legs, species, tree: home, toward: waterside ? start : along, from: start, to: start, t: 1, wait: rand() * 2, climb: 0, mode: "sit", yaw: 0 });
      animals.push({ kind: "squirrel", index: i, body: made.body, tail: made.tail, color: species.fur, size: 1.85 * species.size, lift: species.gait === "walk" ? 0.95 : species.id === "gator" ? 0.4 : species.gait === "slither" ? 0.16 : 0.36, species: species.name });
    });
  }

  let place = featuredPlace(hole.id);
  let held: THREE.Group | null = null;
  let clock = 0;
  let disposed = false;
  if (place || !hole.id.match(/^(node|way|relation)-/)) spawn();
  else void loadCoursePlace(hole.id).then((found) => { if (!disposed) { place = found; spawn(); } });

  const birdAt = (b: Flyer, ahead: number) => {
    const phase = b.phase + ahead * b.speed;
    const drift = Math.sin((clock + ahead) * 0.37 + b.radius) * 1.6;
    return {
      x: b.center.x + Math.cos(phase) * (b.radius + drift),
      y: terrainHeight(hole, b.center) + b.height + Math.sin((clock + ahead) * 0.55 + b.radius) * 0.85 + Math.sin((clock + ahead) * 1.3 + b.flap) * 0.18,
      z: b.center.z + Math.sin(phase) * (b.radius * 0.78 + drift * 0.4),
    };
  };

  return {
    animals,
    visible: () => group.visible,
    region: () => regionOf(place, hole.id),
    predict(a: Animal, ahead: number) {
      if (a.kind === "bird") return birdAt(birds[a.index], ahead);
      const q = walkers[a.index];
      if (!q) return { x: a.body.position.x, y: a.body.position.y + a.lift, z: -a.body.position.z };
      if (q.mode === "run") {
        const dist = Math.hypot(q.to.x - q.from.x, q.to.z - q.from.z) || 1;
        const pace = q.species.gait === "walk" ? 1.6 : q.species.id === "gator" ? 1.1 : q.species.gait === "slither" ? 1.4 : 3.2;
        const t = Math.min(1, q.t + ahead * pace / dist);
        const p = { x: q.from.x + (q.to.x - q.from.x) * t, z: q.from.z + (q.to.z - q.from.z) * t };
        return { ...p, y: terrainHeight(hole, p) + a.lift };
      }
      return { x: q.body.position.x, y: q.body.position.y + a.lift, z: -q.body.position.z };
    },
    hold(a: Animal) { held = a.body; },
    release(a: Animal) {
      if (held !== a.body) return;
      held = null;
      a.body.visible = true;
      a.body.scale.setScalar(a.size);
      if (a.kind === "bird" && birds[a.index]) {
        const b = birds[a.index];
        b.phase = Math.atan2(-a.body.position.z - b.center.z, a.body.position.x - b.center.x);
      }
      if (a.kind === "squirrel" && walkers[a.index]) {
        const q = walkers[a.index];
        const p = { x: a.body.position.x, z: -a.body.position.z };
        q.from = q.to = hole.water.some((w) => inWater(p, w, 0.5)) ? near(q.tree, q.toward) : p;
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
        b.flap += delta * b.species.flap;
        const at = birdAt(b, 0);
        b.body.position.copy(vec(at.x, at.y, at.z));
        const dir = Math.sign(b.speed);
        const hx = -Math.sin(b.phase) * dir, hz = Math.cos(b.phase) * dir;
        b.body.rotation.y = Math.atan2(-hx, hz);
        b.bank = ease(b.bank, dir * 0.28, delta);
        b.body.rotation.z = b.bank;
        b.body.rotation.x = Math.sin(time * 0.55 + b.radius) * 0.08;
        const effort = 0.5 + 0.5 * Math.sin(time * 0.42 + b.radius);
        const flapping = effort > 0.38;
        const flap = flapping ? Math.sin(b.flap) * (0.22 + 0.5 * effort) : 0.08 + Math.sin(time * 1.1 + b.radius) * 0.04;
        b.wings[0].rotation.z = -flap;
        b.wings[1].rotation.z = flap;
        b.wings[0].children[1].rotation.z = -flap * 0.55;
        b.wings[1].children[1].rotation.z = flap * 0.55;
      }
      for (const s of walkers) {
        if (s.body === held) continue;
        s.tail.rotation.x = Math.sin(time * 3.2 + s.tree.x) * 0.12;
        const shape = treeShape(s.tree.scale, s.tree.pine, s.tree);
        if (s.mode === "climb") {
          s.climb += delta;
          const up = Math.min(1, s.climb / 1.4) * (1 - Math.max(0, Math.min(1, (s.climb - 4) / 1.4)));
          const dx = s.from.x - s.tree.x, dz = s.from.z - s.tree.z, d = Math.hypot(dx, dz) || 1;
          const r = shape.trunk + 0.12;
          const p = { x: s.tree.x + dx / d * r, z: s.tree.z + dz / d * r };
          s.body.position.copy(vec(p.x, terrainHeight(hole, p) + up * Math.min(2.4, shape.canopyY * 0.55), p.z));
          const pitch = s.climb < 4 ? Math.PI / 2.4 : -Math.PI / 2.6;
          s.body.rotation.x = ease(s.body.rotation.x, pitch, delta);
          s.body.rotation.y = Math.atan2(dx, -dz);
          if (s.climb > 5.4) { s.mode = "sit"; s.from = s.to = { x: s.tree.x + dx / d * (r + 0.4), z: s.tree.z + dz / d * (r + 0.4) }; s.t = 1; s.wait = 1.2; }
          continue;
        }
        if (s.mode === "sit") {
          s.wait -= delta;
          s.body.position.copy(vec(s.to.x, terrainHeight(hole, s.to), s.to.z));
          s.body.rotation.x = ease(s.body.rotation.x, s.species.gait === "walk" || s.species.gait === "slither" || s.species.id === "gator" ? 0 : 0.35, delta);
          if (s.wait <= 0) {
            s.from = s.to;
            if (s.species.climb && rand() < 0.28) { s.mode = "climb"; s.climb = 0; continue; }
            s.to = near(s.tree, s.toward);
            s.t = 0;
            s.mode = "run";
          }
          continue;
        }
        const dist = Math.hypot(s.to.x - s.from.x, s.to.z - s.from.z) || 1;
        const pace = s.species.gait === "walk" ? 1.6 : s.species.gait === "hop" ? 2.4 : s.species.id === "gator" ? 1.1 : s.species.gait === "slither" ? 1.4 : 3.2;
        s.t = Math.min(1, s.t + delta * pace / dist);
        const glide = s.t * s.t * (3 - 2 * s.t);
        const p = { x: s.from.x + (s.to.x - s.from.x) * glide, z: s.from.z + (s.to.z - s.from.z) * glide };
        const cycle = time * (s.species.gait === "walk" ? 7 : 9);
        const hop = s.species.gait === "walk" || s.species.gait === "slither" || s.species.id === "gator" ? 0 : (0.5 - 0.5 * Math.cos(cycle)) * (s.species.gait === "hop" ? 0.16 : 0.05);
        s.body.position.copy(vec(p.x, terrainHeight(hole, p) + hop, p.z));
        const want = Math.atan2(-(s.to.x - s.from.x), s.to.z - s.from.z);
        s.yaw = ease(s.yaw, want, delta);
        s.body.rotation.set(s.species.gait === "hop" ? -hop * 1.4 : 0, s.yaw, s.species.gait === "slither" ? Math.sin(time * 7) * 0.12 : 0, "YXZ");
        if (s.species.gait === "slither") s.body.children.forEach((child) => { if (typeof child.userData.seg === "number") child.position.x = Math.sin(time * 6 + child.userData.seg * 0.7) * 0.035; });
        s.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(cycle + (i % 2) * Math.PI) * (s.species.id === "gator" ? 0.25 : 0.45); });
        if (s.t >= 1) { s.mode = "sit"; s.wait = 1.2 + rand() * 2.8; }
      }
    },
    dispose() {
      disposed = true;
      scene.remove(group);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
