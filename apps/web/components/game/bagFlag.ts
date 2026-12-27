import * as THREE from "three";
import { BASE_SKILL, type PlayerSkill } from "@/lib/game/skills";
import type { Wind } from "@/lib/game/physics";

export function createBagFlag(bag: THREE.Group, camera: THREE.PerspectiveCamera) {
  const poleMaterial = new THREE.MeshStandardMaterial({ color: 0xe8e6dc, roughness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 2.4, 12), poleMaterial);
  pole.position.set(0, 1.545, -0.24);
  pole.castShadow = true;
  bag.add(pole);

  const pivot = new THREE.Group();
  pivot.name = "bag-wind-flag";
  pivot.position.set(0, 2.73, -0.24);
  bag.add(pivot);
  const droop = new THREE.Group();
  pivot.add(droop);

  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const width = 1.5, height = 0.75;
  const front = new THREE.PlaneGeometry(width, height, 16, 4);
  front.translate(width / 2, -height / 2, 0);
  const back = new THREE.PlaneGeometry(width, height, 16, 4);
  back.rotateY(Math.PI);
  back.translate(width / 2, -height / 2, -0.003);

  const material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.FrontSide });
  const frontMesh = new THREE.Mesh(front, material);
  const backMesh = new THREE.Mesh(back, material);
  droop.add(frontMesh, backMesh);
  for (const mesh of [pole, frontMesh, backMesh]) mesh.raycast = () => {};

  let lastKey = "";
  let initialized = false;
  let droopAngle = 0;
  const originalY = new Map([front, back].map((geometry) => [
    geometry,
    Float32Array.from({ length: geometry.getAttribute("position").count }, (_, i) => geometry.getAttribute("position").getY(i)),
  ]));
  let lastTime = performance.now();
  const toCamera = new THREE.Vector3();

  function draw(skill: PlayerSkill) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#243b53";
    ctx.fillRect(0, 0, canvas.width, 28);
    ctx.fillRect(0, canvas.height - 28, canvas.width, 28);
    ctx.fillStyle = "#3dff6e";
    ctx.fillRect(0, 28, 28, canvas.height - 56);
    ctx.fillStyle = "#17232e";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "800 120px Arial, sans-serif";
    ctx.fillText(skill.name, 526, 145, 900);
    ctx.font = "700 88px Arial, sans-serif";
    ctx.fillText(skill.pdgaNumber ? `PDGA #${skill.pdgaNumber}` : "PDGA: N/A", 526, 280, 900);
    ctx.fillText(`Rating ${skill.rating}`, 526, 395, 900);
    texture.needsUpdate = true;
  }

  return {
    update(wind: Wind, player?: PlayerSkill) {
      const skill = player ?? BASE_SKILL;
      camera.getWorldDirection(toCamera);
      toCamera.negate();
      toCamera.applyAxisAngle(new THREE.Vector3(0, 1, 0), -bag.rotation.y);
      toCamera.y = 0;
      toCamera.normalize();

      const world = new THREE.Vector3(wind.x, 0, -wind.z);
      world.applyAxisAngle(new THREE.Vector3(0, 1, 0), -bag.rotation.y);
      const windSpeed = Math.hypot(wind.x, wind.z);
      // Screen-right is perpendicular to the horizontal direction toward the camera.
      const arrowRight = world.x * toCamera.z - world.z * toCamera.x;
      const key = `${skill.name}|${skill.pdgaNumber ?? ""}|${skill.rating}`;
      if (key !== lastKey) {
        lastKey = key;
        draw(skill);
      }

      const now = performance.now();
      const delta = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const speed = Math.hypot(wind.x, wind.z);
      const calm = speed < 0.1;
      if (!calm) {
        // Wind is stored in game coordinates; convert it into the bag's local space.
        let target = Math.atan2(-world.z, world.x);

        // Turn the flag slightly toward the viewer in headwinds and tailwinds
        // so the player's details remain readable.
        const view = Math.atan2(-toCamera.z, toCamera.x);
        const relative = Math.atan2(Math.sin(target - view), Math.cos(target - view));
        const minimum = THREE.MathUtils.degToRad(60);
        // Prefer the right side, away from the player, for nearly direct headwinds and tailwinds.
        const nearAxis = Math.abs(arrowRight) / windSpeed < 0.15;
        const side = nearAxis || arrowRight > 0 ? 1 : -1;
        const magnitude = Math.abs(relative);
        const readable = THREE.MathUtils.clamp(magnitude, minimum, Math.PI - minimum);
        target = view + side * readable;

        const difference = Math.atan2(Math.sin(target - pivot.rotation.y), Math.cos(target - pivot.rotation.y));
        pivot.rotation.y += initialized ? difference * (1 - Math.exp(-delta * 6)) : difference;
      }
      const targetDroop = calm ? -0.45 : -Math.max(0, 0.35 - speed * 0.08);
      droopAngle = initialized
        ? droopAngle + (targetDroop - droopAngle) * (1 - Math.exp(-delta * 6))
        : targetDroop;
      initialized = true;

      // Keep the whole flag on screen in narrow mobile views.
      droop.scale.setScalar(1);
      if (camera.aspect < 1) {
        camera.updateMatrixWorld();
        droop.updateMatrixWorld(true);
        const start = droop.localToWorld(new THREE.Vector3(0, 0, 0)).project(camera);
        let scale = 1;
        for (const y of [0, -height]) {
          const end = droop.localToWorld(new THREE.Vector3(width, y, 0)).project(camera);
          if (start.x > -0.94 && start.x < 0.94) {
            if (end.x > 0.94) scale = Math.min(scale, (0.94 - start.x) / (end.x - start.x));
            if (end.x < -0.94) scale = Math.min(scale, (-0.94 - start.x) / (end.x - start.x));
          }
        }
        droop.scale.setScalar(Math.max(0.1, scale * (scale < 1 ? 0.95 : 1)));
      }

      const amplitude = calm ? 0.008 : Math.min(0.075, 0.025 + speed * 0.009);
      const time = now / 1000 * (calm ? 1 : 4 + Math.min(speed, 8));
      for (const geometry of [front, back]) {
        const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
        const base = geometry === front ? 0 : -0.003;
        for (let i = 0; i < positions.count; i++) {
          const u = positions.getX(i) / width;
          positions.setY(i, originalY.get(geometry)![i] + Math.sin(droopAngle) * width * u);
          positions.setZ(i, base + Math.sin(u * Math.PI * 2 - time) * amplitude * u);
        }
        positions.needsUpdate = true;
        geometry.computeBoundingSphere();
      }
    },
    dispose() {
      texture.dispose();
    },
  };
}
