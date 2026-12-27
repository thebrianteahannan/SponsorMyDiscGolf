import * as THREE from "three";

const rimHeights = new WeakMap<THREE.BufferGeometry, number>();

function rimHeight(disc: THREE.Object3D) {
  const mesh = disc.children[0]?.children[0] as THREE.Mesh | undefined;
  if (!mesh?.geometry) return 0;
  const geometry = mesh.geometry;
  const cached = rimHeights.get(geometry);
  if (cached !== undefined) return cached;
  const positions = geometry.attributes.position;
  let max = -1;
  let height = 0;
  for (let i = 0; i < positions.count; i++) {
    const r = Math.hypot(positions.getX(i), positions.getZ(i));
    if (r > max) {
      max = r;
      height = positions.getY(i);
    }
  }
  rimHeights.set(geometry, height);
  return height;
}

export function createPreviewAnchor(line: THREE.Line, disc: THREE.Object3D) {
  let source: THREE.BufferGeometry | null = null;
  let original: THREE.Vector3[] = [];
  const previous = new THREE.Matrix4();
  let previousAim = NaN;

  return (aim: number) => {
    if (!line.visible) return;
    const changed = line.geometry !== source;
    if (changed) {
      source = line.geometry;
      const positions = source.getAttribute("position");
      original = [];
      for (let i = 0; positions && i < positions.count; i++) {
        original.push(new THREE.Vector3().fromBufferAttribute(positions, i));
      }
    }
    if (original.length < 2 || !source) return;

    disc.updateMatrixWorld(true);
    if (!changed && previousAim === aim && previous.equals(disc.matrixWorld)) return;
    previous.copy(disc.matrixWorld);
    previousAim = aim;

    const a = aim * Math.PI / 180;
    const forward = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
    const quaternion = disc.getWorldQuaternion(new THREE.Quaternion());
    const local = forward.clone().applyQuaternion(quaternion.clone().invert());
    local.y = 0;
    if (local.lengthSq() < 1e-8) local.set(0, 0, -1);
    local.normalize().multiplyScalar(0.27);
    local.y = rimHeight(disc);
    const front = disc.localToWorld(local);

    // Skip the part of the simulated path that lies behind the front rim.
    let index = 1;
    while (index < original.length - 1 && original[index].clone().sub(front).dot(forward) <= 0) index++;
    const before = original[index - 1];
    const after = original[index];
    const d0 = before.clone().sub(front).dot(forward);
    const d1 = after.clone().sub(front).dot(forward);
    const t = d1 > d0 ? THREE.MathUtils.clamp(-d0 / (d1 - d0), 0, 1) : 0;
    const base = before.clone().lerp(after, t);
    const offset = front.clone().sub(base);

    let total = base.distanceTo(after);
    for (let i = index + 1; i < original.length; i++) total += original[i].distanceTo(original[i - 1]);
    const blendDistance = Math.max(0.001, Math.min(5, total * 0.6));

    const points = [front];
    let traveled = base.distanceTo(after);
    for (let i = index; i < original.length; i++) {
      if (i > index) traveled += original[i].distanceTo(original[i - 1]);
      const weight = i === original.length - 1 ? 0 : 1 - THREE.MathUtils.smoothstep(traveled, 0, blendDistance);
      points.push(original[i].clone().addScaledVector(offset, weight));
    }

    const existing = source.getAttribute("position") as THREE.BufferAttribute;
    points.forEach((p, i) => existing.setXYZ(i, p.x, p.y, p.z));
    existing.needsUpdate = true;
    source.setDrawRange(0, points.length);
    source.computeBoundingSphere();
  };
}
