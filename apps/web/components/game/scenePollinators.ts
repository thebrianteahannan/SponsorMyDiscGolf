import * as THREE from "three";
import type { Hole } from "@/lib/game/holes";
import { pollinatorsFor } from "@/lib/game/pollinators";
import { terrainHeight } from "@/lib/game/terrain";

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);

function makeInsect(kind: "bee" | "yellowjacket" | "hornet", shadows: boolean) {
  const group = new THREE.Group();
  const bodyColor = kind === "hornet" ? 0xc9842a : kind === "bee" ? 0xe0b12a : 0xf0d23a;
  const band = kind === "hornet" ? 0x3a2414 : 0x1a1612;
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.55 }));
  body.scale.set(kind === "hornet" ? 0.16 : 0.12, kind === "hornet" ? 0.1 : 0.08, kind === "hornet" ? 0.22 : 0.17);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: band, roughness: 0.6 }));
  stripe.scale.set(body.scale.x * 1.02, body.scale.y * 1.05, body.scale.z * 0.28);
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xe8eef4, transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.3 });
  const wingGeo = new THREE.PlaneGeometry(kind === "hornet" ? 0.22 : 0.16, kind === "hornet" ? 0.09 : 0.07);
  const left = new THREE.Mesh(wingGeo, wingMat);
  const right = new THREE.Mesh(wingGeo, wingMat);
  left.position.set(-0.05, 0.03, 0);
  right.position.set(0.05, 0.03, 0);
  group.add(body, stripe, left, right);
  group.traverse((node) => { const mesh = node as THREE.Mesh; if (mesh.isMesh) mesh.castShadow = shadows; });
  group.userData.wings = [left, right];
  return group;
}

/** Flowers, bees, and a rare ground nest of yellow jackets or hornets. */
export function createPollinators(scene: THREE.Scene, hole: Hole, canvas: HTMLCanvasElement, camera: THREE.PerspectiveCamera, shadows: boolean, player: () => THREE.Vector3 | null) {
  const layout = pollinatorsFor(hole);
  const parent = canvas.parentElement ?? document.body;
  const root = new THREE.Group();
  root.name = "pollinators";
  scene.add(root);
  const dummy = new THREE.Object3D();
  const flowers = layout.patches.flatMap((patch) => patch.flowers);
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.018, 1, 5);
  const bloomGeo = new THREE.SphereGeometry(1, 8, 6);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f7a32, roughness: 1 });
  const bloomMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
  if (flowers.length) {
    const stems = new THREE.InstancedMesh(stemGeo, stemMat, flowers.length);
    const blooms = new THREE.InstancedMesh(bloomGeo, bloomMat, flowers.length);
    stems.name = "course-flowers";
    stems.frustumCulled = false;
    blooms.frustumCulled = false;
    flowers.forEach((flower, i) => {
      const base = terrainHeight(hole, flower);
      dummy.position.copy(vec(flower.x, base + flower.h / 2, flower.z));
      dummy.scale.set(1, flower.h, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      stems.setMatrixAt(i, dummy.matrix);
      dummy.position.copy(vec(flower.x, base + flower.h + 0.04, flower.z));
      dummy.scale.set(0.16, 0.07, 0.16);
      dummy.updateMatrix();
      blooms.setMatrixAt(i, dummy.matrix);
      blooms.setColorAt(i, new THREE.Color(flower.color));
    });
    stems.instanceMatrix.needsUpdate = true;
    blooms.instanceMatrix.needsUpdate = true;
    if (blooms.instanceColor) blooms.instanceColor.needsUpdate = true;
    root.add(stems, blooms);
  } else {
    stemGeo.dispose();
    bloomGeo.dispose();
    stemMat.dispose();
    bloomMat.dispose();
  }

  const bees = layout.patches.flatMap((patch, p) => [0, 1].map((n) => {
    const insect = makeInsect("bee", shadows);
    root.add(insect);
    return { insect, patch, phase: p * 1.7 + n * 2.4, radius: 0.55 + n * 0.28 };
  }));

  const nest = layout.nest;
  const wasps: { insect: THREE.Group; phase: number }[] = [];
  let nestMesh: THREE.Mesh | null = null;
  if (nest) {
    nestMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 16),
      new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1 }),
    );
    nestMesh.rotation.x = -Math.PI / 2;
    nestMesh.position.copy(vec(nest.x, terrainHeight(hole, nest) + 0.03, nest.z));
    nestMesh.name = "wasp-nest";
    root.add(nestMesh);
    for (let i = 0; i < (nest.kind === "hornet" ? 7 : 9); i++) {
      const insect = makeInsect(nest.kind, shadows);
      insect.visible = false;
      root.add(insect);
      wasps.push({ insect, phase: i * 0.7 });
    }
  }

  const note = document.createElement("p");
  note.hidden = true;
  note.setAttribute("role", "status");
  note.className = "pointer-events-none absolute left-1/2 top-16 z-30 max-w-[min(92%,360px)] -translate-x-1/2 rounded-lg bg-desk/90 px-3 py-2 text-center text-xs text-ink shadow-lg";
  parent.append(note);

  let mode: "nest" | "rise" | "chase" | "return" = "nest";
  let clock = 0;
  let armed = true;
  let told = false;
  const home = nest ? { x: nest.x, z: nest.z } : { x: 0, z: 0 };

  const flap = (insect: THREE.Group, time: number) => {
    const wings = insect.userData.wings as THREE.Mesh[];
    const beat = Math.sin(time * 42) * 0.7;
    wings[0].rotation.z = beat;
    wings[1].rotation.z = -beat;
  };

  return {
    update(delta: number, time: number, hiding: boolean) {
      for (const bee of bees) {
        bee.insect.visible = !hiding;
        if (hiding) continue;
        bee.phase += delta * 1.6;
        const x = bee.patch.x + Math.cos(bee.phase) * bee.radius;
        const z = bee.patch.z + Math.sin(bee.phase * 1.3) * bee.radius;
        const y = terrainHeight(hole, { x, z }) + 0.95 + Math.sin(time * 5 + bee.phase) * 0.1;
        bee.insect.position.copy(vec(x, y, z));
        bee.insect.rotation.y = bee.phase;
        flap(bee.insect, time + bee.phase);
      }
      if (!nest || !wasps.length) return;
      const body = player();
      const avatarAt = body ? { x: body.x, z: -body.z } : null;
      const view = { x: camera.position.x, z: -camera.position.z };
      const here = avatarAt && (!nest || Math.hypot(avatarAt.x - nest.x, avatarAt.z - nest.z) <= Math.hypot(view.x - nest.x, view.z - nest.z)) ? avatarAt : view;
      const near = Math.hypot(here.x - nest.x, here.z - nest.z);
      if (hiding) {
        wasps.forEach((w) => { w.insect.visible = false; });
        return;
      }
      if (mode === "nest" && armed && near < 3.4) {
        mode = "rise";
        clock = 0;
        armed = false;
      }
      if (mode === "nest" && near > 6) armed = true;
      clock += delta;
      wasps.forEach((wasp, i) => {
        wasp.insect.visible = mode !== "nest";
        if (mode === "nest") return;
        wasp.phase += delta * 7;
        let x = nest.x, z = nest.z, y = terrainHeight(hole, nest) + 0.2;
        if (mode === "rise") {
          const t = Math.min(1, clock / 0.7);
          x += Math.cos(wasp.phase) * 0.25 * t;
          z += Math.sin(wasp.phase) * 0.25 * t;
          y = terrainHeight(hole, nest) + 0.15 + t * 1.1;
        }
        if ((mode === "chase" || mode === "return") && here) {
          const goal = mode === "chase" ? here : home;
          const cur = { x: wasp.insect.position.x, z: -wasp.insect.position.z };
          let aimX = goal.x, aimZ = goal.z;
          if (mode === "chase") {
            const dx = cur.x - goal.x, dz = cur.z - goal.z;
            const len = Math.hypot(dx, dz) || 1;
            aimX = goal.x + (dx / len) * 1.45;
            aimZ = goal.z + (dz / len) * 1.45;
          }
          const gx = aimX + Math.cos(wasp.phase) * (mode === "chase" ? 0.4 : 0.2);
          const gz = aimZ + Math.sin(wasp.phase * 1.2) * (mode === "chase" ? 0.4 : 0.2);
          const gy = (mode === "chase" ? terrainHeight(hole, here) + 1.35 : terrainHeight(hole, nest) + 0.25) + Math.sin(time * 8 + i) * 0.12;
          const step = Math.min(1, delta * (nest.kind === "hornet" ? 3.4 : 4.2));
          x = cur.x + (gx - cur.x) * step;
          z = cur.z + (gz - cur.z) * step;
          y = wasp.insect.position.y + (gy - wasp.insect.position.y) * step;
          wasp.insect.rotation.y = Math.atan2(-(gx - cur.x), gz - cur.z);
        }
        wasp.insect.position.copy(vec(x, y, z));
        flap(wasp.insect, time + i);
      });
      if (mode === "rise" && clock > 0.7) { mode = "chase"; clock = 0; }
      if (mode === "chase" && !told) {
        told = true;
        note.hidden = false;
        note.textContent = nest.kind === "hornet" ? "Hornets came out of the ground and are chasing you." : "Yellow jackets came out of the ground and are chasing you.";
      }
      if (mode === "chase" && (clock > 8 || near > 14)) { mode = "return"; clock = 0; note.hidden = true; }
      if (mode === "return" && clock > 2.2) { mode = "nest"; told = false; }
    },
    dispose() {
      scene.remove(root);
      note.remove();
      root.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) m.dispose();
        }
      });
    },
  };
}
