import * as THREE from "three";
import { birdPerches } from "@/lib/game/coursePerches";
import { courseDressing } from "@/lib/game/courseDressing";
import { faunaFor, featuredPlace, loadCoursePlace, regionOf, type BirdSpecies, type GroundSpecies } from "@/lib/game/fauna";
import { distance, hashString, inWater, pathDistance, pointAlong, randomGenerator, teeOf, type Hole, type Point, type Tree } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";
import { treeShape } from "@/lib/game/treeCollision";
import { birdTailGeometry, birdWingGeometry, makeBird, makeGround } from "./wildlifeModels";
import { WILDLIFE_EVENT, wildlifeCount } from "@/lib/game/wildlifeAmount";
import { cruisePoint, flapWings, foldWings, shorePoint, swimPoint, swoopPoint, waterSurface, type Spot } from "./wildlifeMotion";

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);
const ease = (from: number, to: number, delta: number) => from + (to - from) * Math.min(1, delta * 6);
const wet = (id: string) => id === "duck" || id === "goose";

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
  const perches = birdPerches(hole);
  const bushes = courseDressing(hole).bushes;
  const taken = new Set<number>();

  type Flyer = {
    body: THREE.Group; wings: THREE.Object3D[]; species: BirdSpecies; center: Point; radius: number; height: number;
    speed: number; phase: number; flap: number; bank: number; mode: "fly" | "swoop" | "perch" | "lift";
    perch: number; from: Spot; t: number; wait: number; swim: number; angle: number; reach: number;
  };
  type Gait = "run" | "sit" | "climb" | "hide" | "pop" | "dip" | "flee";
  type Walker = {
    fur: string; body: THREE.Group; tail: THREE.Group; legs: THREE.Object3D[]; species: GroundSpecies; tree: Tree;
    toward: Point; from: Point; to: Point; t: number; wait: number; climb: number; mode: Gait; yaw: number;
    shown: boolean; water: number; angle: number; bush: Point;
  };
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
  const dry = (p: Point) => !hole.water.some((w) => inWater(p, w, 0.4));

  function farHome(i: number): Point {
    const tee = teeOf(hole);
    for (let n = 0; n < 16; n++) {
      const along = pointAlong(hole.path, 0.35 + ((i + n) % 5) * 0.12);
      const side = (i + n) % 2 ? 1 : -1;
      const out = hole.fairwayWidth / 2 + 16 + rand() * 10;
      const p = { x: along.x + Math.cos(along.heading) * side * out, z: along.z - Math.sin(along.heading) * side * out };
      if (distance(p, tee) > 42 && pathDistance(p, hole.path) > hole.fairwayWidth / 2 + 10 && dry(p)) return p;
    }
    return { x: tee.x + 46, z: tee.z + 22 };
  }

  function spawn() {
    if (birds.length || walkers.length) return;
    const fauna = faunaFor(hole.id, place);
    fauna.birds.forEach((species, i) => {
      const made = makeBird(species, mat, shadows, ball, wingGeo, tailGeo);
      geometries.push(...made.extras);
      group.add(made.body);
      const along = pointAlong(hole.path, 0.12 + (i / fauna.birds.length) * 0.76);
      const swim = wet(species.id) && hole.water.length ? i % hole.water.length : -1;
      birds.push({
        body: made.body, wings: made.wings, species, center: along,
        radius: 9 + rand() * 12, height: species.height + rand() * 1.6,
        speed: (0.12 + rand() * 0.1) * (i % 2 ? 1 : -1), phase: rand() * 6, flap: rand() * 6, bank: 0,
        mode: "fly", perch: -1, from: { x: along.x, y: 4, z: along.z }, t: 0, wait: 4 + rand() * 10,
        swim, angle: rand() * 6, reach: 0.42 + rand() * 0.28,
      });
      animals.push({ kind: "bird", index: i, body: made.body, wings: made.wings, color: species.color, size: 1.9 * species.size, lift: 0, species: species.name, id: species.id, home: along, span: 2.4 * species.size * species.span });
    });
    fauna.ground.forEach((species, i) => {
      const waterside = (species.id === "gator" || species.id === "snake") && hole.water.length > 0;
      if (!candidates.length && !waterside && species.id !== "deer" && species.id !== "snake") return;
      const along = pointAlong(hole.path, 0.08 + i * 0.16 + rand() * 0.05);
      const side = i % 2 ? 1 : -1;
      const edge = { x: along.x + Math.cos(along.heading) * side * hole.fairwayWidth / 2, z: along.z - Math.sin(along.heading) * side * hole.fairwayWidth / 2 };
      const tree = candidates.length ? candidates.reduce((best, t) => Math.hypot(t.x - edge.x, t.z - edge.z) < Math.hypot(best.x - edge.x, best.z - edge.z) ? t : best) : { x: edge.x, z: edge.z, scale: 1, pine: false };
      const made = makeGround(species, mat, shadows, ball);
      geometries.push(...made.extras);
      group.add(made.body);
      const water = hole.water.length ? i % hole.water.length : -1;
      const angle = rand() * Math.PI * 2;
      const bush = bushes.length ? bushes[i % bushes.length] : { x: tree.x + 1.2, z: tree.z };
      const start = species.id === "deer" ? farHome(i)
        : species.id === "snake" ? { x: bush.x, z: bush.z }
        : species.id === "gator" && water >= 0 ? shorePoint(hole.water[water], angle, 1.1)
        : waterside ? shorePoint(hole.water[water], angle, 1.3)
        : near(tree, along);
      made.body.position.copy(vec(start.x, terrainHeight(hole, start), start.z));
      const home = species.id === "gator" || species.id === "snake" || species.id === "deer" ? { ...tree, x: start.x, z: start.z } : tree;
      const mode: Gait = species.id === "snake" ? "hide" : "sit";
      walkers.push({
        fur: species.fur, body: made.body, tail: made.tail, legs: made.legs, species, tree: home,
        toward: start, from: start, to: start, t: 1, wait: species.id === "snake" ? 6 + rand() * 8 : rand() * 2,
        climb: 0, mode, yaw: 0, shown: true, water, angle, bush,
      });
      animals.push({ kind: "squirrel", index: i, body: made.body, tail: made.tail, color: species.fur, size: species.id === "deer" ? 1 : 1.85 * species.size, lift: species.id === "deer" ? 0.72 : species.gait === "walk" ? 0.95 : species.id === "gator" ? 0.4 : species.gait === "slither" ? 0.16 : 0.36, species: species.name });
    });
    applyAmount();
  }

  function applyAmount() {
    const birdN = wildlifeCount(birds.length);
    const groundN = wildlifeCount(walkers.length);
    birds.forEach((bird, i) => { bird.body.visible = i < birdN; });
    walkers.forEach((walker, i) => {
      walker.shown = i < groundN;
      walker.body.visible = walker.shown && walker.mode !== "hide";
    });
  }

  let place = featuredPlace(hole.id);
  let held: THREE.Group | null = null;
  let clock = 0;
  let disposed = false;
  if (place || !hole.id.match(/^(node|way|relation)-/)) spawn();
  else void loadCoursePlace(hole.id).then((found) => { if (!disposed) { place = found; spawn(); } });
  const onAmount = () => applyAmount();
  window.addEventListener(WILDLIFE_EVENT, onAmount);

  const birdAt = (b: Flyer, ahead: number): Spot => {
    if (b.swim >= 0 && hole.water[b.swim]) {
      return swimPoint(hole, hole.water[b.swim], b.angle + ahead * 0.35, b.reach, Math.sin((clock + ahead) * 1.4 + b.flap) * 0.025);
    }
    if (b.mode === "perch" && perches[b.perch]) {
      const p = perches[b.perch];
      return { x: p.x, y: p.y + 0.08, z: p.z };
    }
    if ((b.mode === "swoop" || b.mode === "lift") && perches[b.perch]) {
      return swoopPoint(b.mode === "lift" ? { x: perches[b.perch].x, y: perches[b.perch].y, z: perches[b.perch].z } : b.from, b.mode === "lift" ? { ...cruisePoint(hole, b.center, b.radius, b.height, b.phase, b.flap, clock + ahead), yaw: 0, kind: "branch" } : perches[b.perch], Math.min(1, b.t + ahead / 2.2));
    }
    return cruisePoint(hole, b.center, b.radius, b.height, b.phase + ahead * b.speed, b.flap, clock + ahead);
  };

  function freePerch(from: Spot) {
    let best = -1, bestD = 28;
    const signs = rand() < 0.025;
    for (let i = 0; i < perches.length; i++) {
      if (taken.has(i) || (!signs && perches[i].kind === "sign")) continue;
      const d = Math.hypot(perches[i].x - from.x, perches[i].z - from.z);
      if (d < bestD && d > 2) { best = i; bestD = d; }
    }
    return best;
  }

  function poseBird(b: Flyer, at: Spot, time: number, delta: number) {
    b.body.position.copy(vec(at.x, at.y, at.z));
    b.flap += delta * b.species.flap * (b.mode === "swoop" || b.mode === "lift" ? 1.4 : 1);
    if (b.swim >= 0 || b.mode === "perch") {
      foldWings(b.wings);
      b.body.rotation.z = ease(b.body.rotation.z, 0, delta);
      b.body.rotation.x = b.swim >= 0 ? Math.sin(time * 0.7 + b.flap) * 0.12 : Math.sin(time * 1.4 + b.flap) * 0.05;
      return;
    }
    const effort = b.mode === "fly" ? 0.5 + 0.5 * Math.sin(time * 0.42 + b.radius) : 0.85;
    flapWings(b.wings, b.flap, effort, time, b.radius);
  }

  function walkerGround(q: Walker, p: Point, hop = 0) {
    if (q.species.id === "gator" && q.water >= 0 && hole.water[q.water] && inWater(p, hole.water[q.water], 0.2)) {
      const surface = waterSurface(hole, hole.water[q.water], p);
      const sink = q.mode === "dip" ? 0.28 : 0.08;
      return surface - sink + hop;
    }
    return terrainHeight(hole, p) + hop;
  }

  return {
    animals,
    visible: () => group.visible,
    region: () => regionOf(place, hole.id),
    predict(a: Animal, ahead: number) {
      if (a.kind === "bird") return birdAt(birds[a.index], ahead);
      const q = walkers[a.index];
      if (!q) return { x: a.body.position.x, y: a.body.position.y + a.lift, z: -a.body.position.z };
      if (q.mode === "run" || q.mode === "flee" || q.mode === "pop") {
        const dist = Math.hypot(q.to.x - q.from.x, q.to.z - q.from.z) || 1;
        const pace = q.species.gait === "walk" ? 1.15 : q.species.id === "gator" ? 0.7 : q.species.gait === "slither" ? 0.9 : 3.2;
        const t = Math.min(1, q.t + ahead * pace / dist);
        const p = { x: q.from.x + (q.to.x - q.from.x) * t, z: q.from.z + (q.to.z - q.from.z) * t };
        return { ...p, y: walkerGround(q, p) + a.lift };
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
        if (b.perch >= 0) { taken.delete(b.perch); b.perch = -1; }
        b.mode = "fly";
        b.phase = Math.atan2(-a.body.position.z - b.center.z, a.body.position.x - b.center.x);
      }
      if (a.kind === "squirrel" && walkers[a.index]) {
        const q = walkers[a.index];
        const p = { x: a.body.position.x, z: -a.body.position.z };
        q.from = q.to = hole.water.some((w) => inWater(p, w, 0.5)) && q.species.id !== "gator" ? near(q.tree, q.toward) : p;
        q.mode = q.species.id === "snake" ? "hide" : "sit"; q.t = 1; q.wait = 1; q.climb = 0;
        q.body.visible = q.shown && q.mode !== "hide";
      }
    },
    update(delta: number, time: number, hiding: boolean, human?: Point) {
      clock = time;
      group.visible = !hiding || held !== null;
      if (!group.visible) return;
      for (const b of birds) {
        if (b.body === held) continue;
        if (b.swim >= 0 && hole.water[b.swim]) {
          b.angle += delta * (0.22 + (Math.floor(time / 7 + b.flap) % 3 === 0 ? 0 : 0.12));
          const at = birdAt(b, 0);
          poseBird(b, at, time, delta);
          b.body.rotation.y = b.angle + Math.PI / 2;
          continue;
        }
        b.wait -= delta;
        if (b.mode === "fly") {
          b.phase += delta * b.speed;
          const at = birdAt(b, 0);
          const dir = Math.sign(b.speed);
          const hx = -Math.sin(b.phase) * dir, hz = Math.cos(b.phase) * dir;
          b.body.rotation.y = Math.atan2(-hx, hz);
          b.bank = ease(b.bank, dir * 0.28, delta);
          b.body.rotation.z = b.bank;
          b.body.rotation.x = Math.sin(time * 0.55 + b.radius) * 0.08;
          poseBird(b, at, time, delta);
          if (b.wait <= 0 && rand() < 0.55) {
            const perch = freePerch(at);
            if (perch >= 0) {
              taken.add(perch);
              b.perch = perch;
              b.from = at;
              b.t = 0;
              b.mode = "swoop";
            } else b.wait = 3 + rand() * 4;
          } else if (b.wait <= 0) b.wait = 4 + rand() * 6;
          continue;
        }
        if (b.mode === "swoop" || b.mode === "lift") {
          b.t = Math.min(1, b.t + delta / 2.2);
          const at = birdAt(b, 0);
          const next = birdAt(b, 0.05);
          b.body.rotation.y = Math.atan2(-(next.x - at.x), next.z - at.z);
          b.body.rotation.z = ease(b.body.rotation.z, 0, delta);
          b.body.rotation.x = b.mode === "swoop" ? 0.18 : -0.12;
          poseBird(b, at, time, delta);
          if (b.t >= 1) {
            if (b.mode === "swoop") { b.mode = "perch"; b.wait = 3.5 + rand() * 5; }
            else { taken.delete(b.perch); b.perch = -1; b.mode = "fly"; b.wait = 6 + rand() * 8; }
          }
          continue;
        }
        const perch = perches[b.perch];
        if (perch) {
          poseBird(b, { x: perch.x, y: perch.y + 0.08, z: perch.z }, time, delta);
          b.body.rotation.y = perch.yaw + Math.sin(time * 0.6 + b.flap) * 0.25;
        }
        if (b.wait <= 0) { b.mode = "lift"; b.t = 0; b.from = birdAt(b, 0); }
      }
      for (const s of walkers) {
        if (s.body === held) continue;
        s.tail.rotation.x = Math.sin(time * 3.2 + s.tree.x) * 0.12;
        if (s.species.id === "snake") {
          updateSnake(s, delta, time);
          continue;
        }
        if (s.species.id === "gator") {
          updateGator(s, delta, time);
          continue;
        }
        if (s.species.id === "deer") {
          updateDeer(s, delta, time, human);
          continue;
        }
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
        stepWalker(s, delta, time, s.species.gait === "walk" ? 1.6 : s.species.gait === "hop" ? 2.4 : 3.2);
      }
    },
    dispose() {
      disposed = true;
      window.removeEventListener(WILDLIFE_EVENT, onAmount);
      scene.remove(group);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };

  function stepWalker(s: Walker, delta: number, time: number, pace: number) {
    const dist = Math.hypot(s.to.x - s.from.x, s.to.z - s.from.z) || 1;
    s.t = Math.min(1, s.t + delta * pace / dist);
    const glide = s.t * s.t * (3 - 2 * s.t);
    const p = { x: s.from.x + (s.to.x - s.from.x) * glide, z: s.from.z + (s.to.z - s.from.z) * glide };
    const cycle = time * (s.species.gait === "walk" ? 7 : 9);
    const hop = s.species.gait === "walk" || s.species.gait === "slither" || s.species.id === "gator" ? 0 : (0.5 - 0.5 * Math.cos(cycle)) * (s.species.gait === "hop" ? 0.16 : 0.05);
    s.body.position.copy(vec(p.x, walkerGround(s, p, hop), p.z));
    const want = Math.atan2(-(s.to.x - s.from.x), s.to.z - s.from.z);
    s.yaw = ease(s.yaw, want, delta);
    s.body.rotation.set(s.species.gait === "hop" ? -hop * 1.4 : 0, s.yaw, s.species.gait === "slither" ? Math.sin(time * 7) * 0.12 : 0, "YXZ");
    if (s.species.gait === "slither") s.body.children.forEach((child) => { if (typeof child.userData.seg === "number") child.position.x = Math.sin(time * 6 + child.userData.seg * 0.7) * 0.035; });
    s.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(cycle + (i % 2) * Math.PI) * (s.species.id === "gator" ? 0.18 : s.species.id === "deer" ? 0.22 : 0.45); });
    if (s.t >= 1) { s.mode = "sit"; s.wait = 1.2 + rand() * 2.8; }
  }

  function updateSnake(s: Walker, delta: number, time: number) {
    s.body.visible = s.body === held || (s.shown && s.mode !== "hide");
    if (!s.shown && s.body !== held) return;
    if (s.mode === "hide") {
      s.wait -= delta;
      s.body.position.copy(vec(s.bush.x, terrainHeight(hole, s.bush) - 0.02, s.bush.z));
      if (s.wait <= 0) {
        const out = 1.3 + rand() * 1.4;
        const ang = rand() * Math.PI * 2;
        s.from = { x: s.bush.x, z: s.bush.z };
        s.to = { x: s.bush.x + Math.cos(ang) * out, z: s.bush.z + Math.sin(ang) * out };
        if (!dry(s.to)) s.to = { x: s.bush.x + 1.1, z: s.bush.z };
        s.t = 0;
        s.mode = "pop";
        s.body.visible = true;
      }
      return;
    }
    if (s.mode === "pop" || s.mode === "run") {
      const leaving = s.mode;
      stepWalker(s, delta, time, 0.85);
      if (s.t >= 1) {
        if (leaving === "pop") { s.mode = "sit"; s.wait = 1.4 + rand() * 1.6; s.body.visible = s.shown; }
        else { s.mode = "hide"; s.wait = 8 + rand() * 10; s.body.visible = false; }
      }
      return;
    }
    s.wait -= delta;
    s.body.position.copy(vec(s.to.x, terrainHeight(hole, s.to), s.to.z));
    s.body.children.forEach((child) => { if (typeof child.userData.seg === "number") child.position.x = Math.sin(time * 3 + child.userData.seg * 0.7) * 0.02; });
    if (s.wait <= 0) {
      s.from = s.to;
      s.to = { x: s.bush.x, z: s.bush.z };
      s.t = 0;
      s.mode = "run";
    }
  }

  function updateGator(s: Walker, delta: number, time: number) {
    const water = hole.water[s.water];
    if (!water) {
      if (s.mode === "sit" || s.mode === "dip") {
        s.wait -= delta;
        s.body.position.copy(vec(s.to.x, terrainHeight(hole, s.to), s.to.z));
        if (s.wait <= 0) {
          s.from = s.to;
          s.to = near(s.tree, { x: s.tree.x + 5, z: s.tree.z + 3 });
          s.t = 0;
          s.mode = "run";
        }
        return;
      }
      stepWalker(s, delta, time, 0.65);
      return;
    }
    if (s.mode === "sit") {
      s.wait -= delta;
      const shore = shorePoint(water, s.angle, 1.05);
      s.body.position.copy(vec(shore.x, walkerGround(s, shore), shore.z));
      s.body.rotation.x = ease(s.body.rotation.x, 0, delta);
      if (s.wait <= 0) {
        const roll = rand();
        if (roll < 0.45) { s.mode = "dip"; s.wait = 2.2 + rand() * 2.4; s.from = shore; s.to = shorePoint(water, s.angle, -0.7); }
        else {
          s.angle += (rand() - 0.5) * 0.7;
          s.from = shore;
          s.to = shorePoint(water, s.angle, 1.05);
          s.t = 0;
          s.mode = "run";
        }
      }
      return;
    }
    if (s.mode === "dip") {
      s.wait -= delta;
      const t = Math.min(1, (2.2 - Math.min(2.2, s.wait)) / 1.1);
      const p = { x: s.from.x + (s.to.x - s.from.x) * Math.min(1, t), z: s.from.z + (s.to.z - s.from.z) * Math.min(1, t) };
      s.body.position.copy(vec(p.x, walkerGround(s, p), p.z));
      s.body.rotation.y = Math.atan2(-(s.to.x - s.from.x), s.to.z - s.from.z);
      if (s.wait <= 0) { s.mode = "sit"; s.wait = 2.5 + rand() * 3; s.angle += 0.15; }
      return;
    }
    stepWalker(s, delta, time, 0.65);
  }

  function updateDeer(s: Walker, delta: number, time: number, human?: Point) {
    const here = { x: s.body.position.x, z: -s.body.position.z };
    const close = human && distance(here, human) < 34;
    if (close && s.mode !== "flee") {
      const away = Math.atan2(here.z - human!.z, here.x - human!.x);
      const dest = { x: here.x + Math.cos(away) * 22, z: here.z + Math.sin(away) * 22 };
      s.from = here;
      s.to = dry(dest) && distance(dest, human!) > 32 ? dest : farHome(2);
      s.t = 0;
      s.mode = "flee";
    }
    if (s.mode === "flee" || s.mode === "run") {
      const neck = s.body.getObjectByName("deer-neck");
      if (neck) neck.rotation.x = ease(neck.rotation.x, -0.28, delta);
      stepWalker(s, delta, time, s.mode === "flee" ? 1.7 : 0.7);
      if (s.t >= 1) { s.mode = "sit"; s.wait = 5 + rand() * 6; }
      return;
    }
    s.wait -= delta;
    s.body.position.copy(vec(s.to.x, terrainHeight(hole, s.to), s.to.z));
    s.legs.forEach((leg) => { leg.rotation.x = ease(leg.rotation.x, 0, delta); });
    const neck = s.body.getObjectByName("deer-neck");
    const graze = Math.sin(time * 0.35 + s.tree.x) > 0.15 ? -2.45 : -0.38;
    if (neck) neck.rotation.x = ease(neck.rotation.x, graze, delta);
    else s.body.rotation.x = ease(s.body.rotation.x, Math.sin(time * 0.35 + s.tree.x) > 0.15 ? 0.55 : 0.08, delta);
    if (human) s.body.rotation.y = ease(s.body.rotation.y, Math.atan2(-(human.x - s.to.x), human.z - s.to.z), delta * 0.4);
    if (s.wait <= 0) {
      const ang = rand() * Math.PI * 2;
      const step = { x: s.to.x + Math.cos(ang) * (1.2 + rand() * 1.6), z: s.to.z + Math.sin(ang) * (1.2 + rand() * 1.6) };
      if (dry(step) && pathDistance(step, hole.path) > hole.fairwayWidth / 2 + 8 && distance(step, teeOf(hole)) > 36 && (!human || distance(step, human) > 32)) {
        s.from = s.to;
        s.to = step;
        s.t = 0;
        s.mode = "run";
      } else s.wait = 3 + rand() * 3;
    }
  }
}
