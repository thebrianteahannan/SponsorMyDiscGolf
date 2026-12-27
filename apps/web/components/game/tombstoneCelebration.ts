import * as THREE from "three";
import type { Simulation } from "@/lib/game/physics";
import type { Hole } from "@/lib/game/holes";
import { terrainHeight } from "@/lib/game/terrain";

const DURATION = 3.2;

export function createTombstoneCelebration(scene: THREE.Scene, canvas: HTMLCanvasElement, disc: THREE.Group, hole?: Hole) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const colors = ["#3dff6e", "#ffd23f", "#ff5c8a", "#4cc9f0", "#ffffff"];
  const count = 90;
  const geometry = new THREE.PlaneGeometry(0.055, 0.09);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const confetti = new THREE.InstancedMesh(geometry, material, count);
  confetti.frustumCulled = false;
  const particles = Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
    const speed = 0.6 + Math.random() * 1.5;
    confetti.setColorAt(i, new THREE.Color(colors[i % colors.length]));
    return {
      velocity: new THREE.Vector3(Math.cos(angle) * speed, 2.2 + Math.random() * 2.2, Math.sin(angle) * speed),
      spin: 3 + Math.random() * 6,
    };
  });
  group.add(confetti);

  const ringGeometry = new THREE.RingGeometry(0.35, 0.43, 48);
  const ringMaterial = new THREE.MeshBasicMaterial({ color: "#ffd23f", transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const ring = new THREE.Mesh(ringGeometry, ringMaterial);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);

  const banner = document.createElement("div");
  banner.setAttribute("role", "status");
  banner.hidden = true;
  banner.style.cssText = "position:absolute;left:50%;top:18%;transform:translateX(-50%);z-index:20;pointer-events:none;text-align:center;white-space:nowrap;padding:10px 24px;border-radius:16px;background:rgba(10,20,16,.82);border:1px solid rgba(255,210,63,.8);box-shadow:0 8px 30px rgba(0,0,0,.3);";
  const title = document.createElement("div");
  title.textContent = "TOMBSTONE!";
  title.style.cssText = "font-size:clamp(30px,5vw,56px);font-weight:900;letter-spacing:.04em;line-height:1.1;color:#ffd23f;";
  const subtitle = document.createElement("div");
  subtitle.textContent = "Stuck upright in the ground!";
  subtitle.style.cssText = "font-size:14px;font-weight:600;color:#fff;margin-top:3px;";
  banner.append(title, subtitle);
  canvas.parentElement?.appendChild(banner);

  let active = false;
  let elapsed = 0;
  const dummy = new THREE.Object3D();
  const center = new THREE.Vector3();

  function renderParticles() {
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const t = elapsed;
      dummy.position.set(
        p.velocity.x * t,
        Math.max(0.03, 0.25 + p.velocity.y * t - 2.4 * t * t),
        p.velocity.z * t,
      );
      dummy.rotation.set(t * p.spin, t * p.spin * 0.7, i);
      const scale = elapsed > DURATION - 0.5 ? Math.max(0, (DURATION - elapsed) / 0.5) : 1;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      confetti.setMatrixAt(i, dummy.matrix);
    }
    confetti.instanceMatrix.needsUpdate = true;
    const pulse = (elapsed % 1.1) / 1.1;
    ring.scale.setScalar(1 + pulse * 2.2);
    ringMaterial.opacity = 0.9 * (1 - pulse);
    const pop = Math.min(1, elapsed / 0.25);
    banner.style.transform = `translateX(-50%) scale(${0.6 + 0.4 * pop + Math.sin(pop * Math.PI) * 0.12})`;
  }

  return {
    active: () => active,
    start(sim: Simulation) {
      const last = sim.frames[sim.frames.length - 1];
      active = true;
      elapsed = 0;
      center.set(last.x, terrainHeight(hole, last), -last.z);
      group.position.copy(center);
      disc.position.set(last.x, last.y, -last.z);
      disc.rotation.set(0, -last.heading, -last.bank, "YXZ");
      disc.scale.setScalar(1);
      group.visible = true;
      banner.hidden = false;
      renderParticles();
    },
    update(delta: number, desired: THREE.Vector3, desiredLook: THREE.Vector3, sim: Simulation) {
      elapsed += delta;
      const last = sim.frames[sim.frames.length - 1];
      disc.position.set(last.x, last.y, -last.z);
      disc.rotation.set(0, -last.heading, -last.bank, "YXZ");
      renderParticles();

      // View the upright disc from the side so its face is visible.
      const forward = new THREE.Vector3(Math.sin(last.heading), 0, -Math.cos(last.heading));
      const side = new THREE.Vector3(Math.cos(last.heading), 0, Math.sin(last.heading));
      const angle = 0.35 * Math.sin(elapsed * 0.7);
      const direction = side.multiplyScalar(Math.cos(angle)).addScaledVector(forward, -0.65 + Math.sin(angle) * 0.2).normalize();
      desired.copy(center).addScaledVector(direction, 1.9);
      desired.y = center.y + 0.85;
      desiredLook.copy(center);
      desiredLook.y = center.y + 0.3;
      return elapsed < DURATION;
    },
    stop() {
      active = false;
      group.visible = false;
      banner.hidden = true;
    },
    dispose() {
      scene.remove(group);
      banner.remove();
      geometry.dispose();
      material.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
      confetti.dispose();
    },
  };
}
