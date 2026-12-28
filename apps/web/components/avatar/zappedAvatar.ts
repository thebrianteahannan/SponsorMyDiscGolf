import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import type { createThrowRig } from "./throwAnimation";

type Rig = ReturnType<typeof createThrowRig>;
const smooth = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

/** Cartoon electrocution for the player's avatar. */
export function createZappedAvatar(model: AvatarModel, rig: Rig, home: THREE.Vector3, yaw: number, calm: boolean) {
  const saved = new Map<THREE.MeshStandardMaterial, { color: THREE.Color; emissive: THREE.Color; intensity: number }>();
  model.group.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m instanceof THREE.MeshStandardMaterial && !saved.has(m)) saved.set(m, { color: m.color.clone(), emissive: m.emissive.clone(), intensity: m.emissiveIntensity });
  });
  const soot = new THREE.Color(0x2a2725);
  const spark = new THREE.Color(0x9fd8ff);
  const facing = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const side = new THREE.Vector3(-facing.z, 0, facing.x);
  const h = model.height;
  const width = model.arms[1].position.x / 0.27;

  // Frizzy hair standing on end.
  const frizz = new THREE.Group();
  const spike = new THREE.ConeGeometry(0.025, 0.22, 6).translate(0, 0.11, 0);
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1c1a19, roughness: 1 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const s = new THREE.Mesh(spike, hairMat);
    const tilt = 0.25 + (i % 3) * 0.25;
    s.position.set(Math.cos(a) * 0.1, 0.15, Math.sin(a) * 0.1);
    s.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
    frizz.add(s);
  }
  model.head.add(frizz);

  const stars = new THREE.Group();
  const starGeo = new THREE.OctahedronGeometry(0.05);
  const starMat = new THREE.MeshBasicMaterial({ color: 0xffe14d, toneMapped: false });
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(starGeo, starMat);
    const a = (i / 4) * Math.PI * 2;
    s.position.set(Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32);
    stars.add(s);
  }
  stars.position.y = 0.45;
  model.head.add(stars);

  const point = (x: number, f: number, y: number) => {
    const p = home.clone().addScaledVector(side, x * width).addScaledVector(facing, f);
    p.y = home.y + y;
    return p;
  };

  return {
    update(t: number, duration: number) {
      const shock = t < 1.3 ? 1 : 0;
      const daze = smooth((t - 1.2) / 0.4) * (1 - smooth((t - (duration - 1.2)) / 0.6));
      const shake = smooth((t - (duration - 1.3)) / 0.2) * (1 - smooth((t - (duration - 0.5)) / 0.4));
      const jitter = shock ? (calm ? 0.01 : 0.035) : 0;
      model.group.position.copy(home).addScaledVector(side, Math.sin(t * 70) * jitter);
      model.group.position.y = home.y + (shock ? Math.abs(Math.sin(t * 18)) * 0.12 : 0);
      model.group.rotation.set(0, yaw, 0);
      model.body.position.set(0, -0.03 * (1 - shock), 0);
      model.body.quaternion.identity();
      model.torso.rotation.set(shock ? 0.18 : -0.12 * daze, Math.sin(t * 20) * 0.35 * shake, Math.sin(t * 3) * 0.12 * daze, "YXZ");
      model.head.rotation.set(shock ? 0.35 : -0.15 * daze, Math.sin(t * 24) * 0.5 * shake, Math.sin(t * 3 + 1) * 0.25 * daze);
      model.group.updateMatrixWorld(true);
      const lift = model.group.position.y - home.y;
      const feet: [THREE.Vector3, THREE.Vector3] = [point(-0.16 - 0.08 * shock, 0, 0.08 + lift), point(0.16 + 0.08 * shock, 0, 0.08 + lift)];
      const wave = Math.sin(t * 40) * 0.08 * shock;
      const right = shock ? point(0.75, 0.05, 1.75 * h + wave) : point(0.3 + 0.15 * daze, 0.05 + 0.1 * daze, (0.92 + 0.1 * daze) * h);
      const left = shock ? point(-0.75, 0.05, 1.75 * h - wave) : point(-0.3 - 0.15 * daze, 0.05 + 0.1 * daze, (0.92 + 0.1 * daze) * h);
      rig.holdOut(right, { feet, footYaw: [0, 0], leftHand: left, leftLift: 0 });

      const flicker = shock && (calm || Math.floor(t * 16) % 2 === 0);
      const grime = smooth((t - 1.1) / 0.3) * (1 - smooth((t - (duration - 1.0)) / 0.8));
      saved.forEach((o, m) => {
        m.color.copy(o.color).lerp(soot, grime * 0.7);
        if (flicker) { m.emissive.copy(spark); m.emissiveIntensity = 1.2; }
        else { m.emissive.copy(o.emissive); m.emissiveIntensity = o.intensity; }
      });
      frizz.visible = t > 0.1 && grime + shock > 0.05;
      frizz.scale.setScalar(Math.max(0.01, shock ? 1 : grime));
      stars.visible = daze > 0.05;
      stars.rotation.y = t * 5;
      stars.scale.setScalar(Math.max(0.01, daze));
    },
    head: () => model.head.getWorldPosition(new THREE.Vector3()),
    dispose() {
      saved.forEach((o, m) => { m.color.copy(o.color); m.emissive.copy(o.emissive); m.emissiveIntensity = o.intensity; });
      model.head.remove(frizz, stars);
      spike.dispose(); hairMat.dispose(); starGeo.dispose(); starMat.dispose();
      model.group.position.copy(home);
      model.head.rotation.set(0, 0, 0);
    },
  };
}
