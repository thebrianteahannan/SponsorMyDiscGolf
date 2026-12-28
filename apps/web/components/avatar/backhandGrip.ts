import * as THREE from "three";

const UP = new THREE.Vector3(0, 1, 0);

type Profile = { top: (r: number) => number; rim: number; bottom: number };
const profiles = new WeakMap<THREE.BufferGeometry, Profile>();

function profileOf(disc: THREE.Object3D): Profile {
  const mesh = disc.children[0]?.children[0] as THREE.Mesh | undefined;
  const geometry = mesh?.geometry;
  if (!geometry) return { top: () => 0.015, rim: -0.01, bottom: -0.035 };
  const cached = profiles.get(geometry);
  if (cached) return cached;
  const positions = geometry.attributes.position;
  const bins = new Array<number>(28).fill(-Infinity);
  let bottom = Infinity;
  for (let i = 0; i < positions.count; i++) {
    const r = Math.hypot(positions.getX(i), positions.getZ(i));
    const y = positions.getY(i);
    const b = Math.min(27, Math.floor(r / 0.01));
    bins[b] = Math.max(bins[b], y);
    bottom = Math.min(bottom, y);
  }
  for (let i = 1; i < bins.length; i++) if (!Number.isFinite(bins[i])) bins[i] = bins[i - 1];
  const top = (r: number) => bins[THREE.MathUtils.clamp(Math.floor(r / 0.01), 0, 26)];
  const profile = { top, rim: top(0.265), bottom };
  profiles.set(geometry, profile);
  return profile;
}

export function forearmDirection(hand: THREE.Object3D) {
  const elbow = hand.parent!.getWorldPosition(new THREE.Vector3());
  return hand.getWorldPosition(new THREE.Vector3()).sub(elbow).normalize();
}

// Place the disc ahead of the wrist, following the forearm and sitting slightly toward the thumb side.
export function holdBackhandDisc(disc: THREE.Object3D, hand: THREE.Object3D, preferred: THREE.Vector3, follow = 0.65) {
  const wrist = hand.getWorldPosition(new THREE.Vector3());
  const normal = UP.clone().applyQuaternion(disc.quaternion).normalize();
  const flatten = (v: THREE.Vector3) => v.addScaledVector(normal, -v.dot(normal)).normalize();
  const along = flatten(forearmDirection(hand));
  const wanted = flatten(preferred.clone());
  const direction = flatten(wanted.lerp(along, follow)).applyAxisAngle(normal, 0.35);
  const s = disc.scale.x;
  disc.position.copy(wrist)
    .addScaledVector(direction, 0.27 * s + 0.075)
    .addScaledVector(normal, 0.012);
}

// Right-handed backhand power grip: rim in the palm, thumb on top, four fingers curled under the rim.
export function createBackhandGrip(parent: THREE.Object3D, material: THREE.Material, shadows: boolean) {
  const group = new THREE.Group();
  group.visible = false;
  parent.add(group);
  const sphere = new THREE.SphereGeometry(1, 14, 10);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 12);

  function blob() {
    const m = new THREE.Mesh(sphere, material);
    m.castShadow = shadows;
    group.add(m);
    return m;
  }
  function segment() {
    const m = new THREE.Mesh(cylinder, material);
    m.castShadow = shadows;
    group.add(m);
    return m;
  }
  function link(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, radius: number) {
    const dir = b.clone().sub(a);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.scale.set(radius, Math.max(dir.length(), 1e-4), radius);
    m.quaternion.setFromUnitVectors(UP, dir.normalize());
  }
  function digit(radii: number[]) {
    const joints = radii.map((r) => {
      const j = blob();
      j.scale.setScalar(r);
      return j;
    });
    const links = radii.slice(1).map(() => segment());
    return (points: THREE.Vector3[]) => {
      joints.forEach((j, i) => j.position.copy(points[i]));
      links.forEach((l, i) => link(l, points[i], points[i + 1], (radii[i] + radii[i + 1]) / 2));
    };
  }

  const wristJoint = blob();
  const wristLink = segment();
  const palm = blob();
  const heel = blob();
  const knuckles = blob();
  const thumb = digit([0.024, 0.02, 0.018, 0.015]);
  const fingers = [0.0175, 0.018, 0.017, 0.015].map((r) => digit([r, r * 0.95, r * 0.88, r * 0.8]));

  function place(disc: THREE.Object3D, hand: THREE.Object3D) {
    const center = disc.getWorldPosition(new THREE.Vector3());
    const wristWorld = hand.getWorldPosition(new THREE.Vector3());
    const normal = UP.clone().applyQuaternion(disc.getWorldQuaternion(new THREE.Quaternion())).normalize();
    const outward = wristWorld.clone().sub(center);
    outward.addScaledVector(normal, -outward.dot(normal)).normalize();
    const tangent = new THREE.Vector3().crossVectors(outward, normal).normalize();
    group.position.copy(parent.worldToLocal(center.clone()));
    const rotation = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(outward, normal, tangent));
    group.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(rotation));
    group.updateMatrixWorld(true);

    const s = disc.scale.x;
    const R = 0.27 * s;
    const profile = profileOf(disc);
    const top = (r: number) => profile.top(r / s) * s;
    const rim = profile.rim * s;
    const bottom = profile.bottom * s;
    // Point on the disc's circumference: radial offset from the rim, height, and arc distance.
    const at = (dr: number, y: number, arc: number) => {
      const a = arc / R;
      const r = R + dr;
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    };

    const w = group.worldToLocal(wristWorld.clone());
    const elbow = group.worldToLocal(hand.parent!.getWorldPosition(new THREE.Vector3()));
    const forearm = w.clone().sub(elbow).normalize();

    // Forward along the hand follows the forearm onto the disc.
    const flat = new THREE.Vector3(forearm.x, 0, forearm.z).normalize();
    const bend = THREE.MathUtils.clamp(Math.atan2(flat.z, -flat.x) * 0.6, -0.45, 0.45);
    const forward = new THREE.Vector3(-Math.cos(bend), 0, Math.sin(bend));
    const thumbSide = new THREE.Vector3().crossVectors(UP, forward).normalize();
    const fromWrist = (f: number, side: number, y = 0) => w.clone().addScaledVector(forward, f).addScaledVector(thumbSide, side).setY(y);
    const onTop = (p: THREE.Vector3, lift: number) => p.setY(top(Math.min(Math.hypot(p.x, p.z), R)) + lift);
    const arcOf = (p: THREE.Vector3) => Math.atan2(p.z, p.x) * R;

    // Knuckles sit on the rim, offset toward the pinky side so the thumb can lead.
    const knuckleArc = arcOf(fromWrist(0.09, -0.035));
    const knuckleLine = at(0.016, rim - 0.016, knuckleArc);
    const palmCenter = w.clone().lerp(knuckleLine, 0.5);
    const axis = knuckleLine.clone().sub(w);
    const length = axis.length();
    axis.normalize();
    const across = new THREE.Vector3().crossVectors(UP, axis).normalize();
    const thickness = new THREE.Vector3().crossVectors(across, axis).normalize();
    const basis = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(axis, thickness, across));

    wristJoint.position.copy(w);
    wristJoint.scale.setScalar(0.044);
    link(wristLink, w.clone().addScaledVector(forearm, -0.02), palmCenter, 0.04);

    palm.position.copy(palmCenter);
    palm.quaternion.copy(basis);
    palm.scale.set(Math.max(0.055, length * 0.7), 0.034, 0.06);

    heel.position.copy(fromWrist(0.035, 0.03, w.y + 0.014));
    heel.quaternion.copy(basis);
    heel.scale.set(0.045, 0.026, 0.03);

    knuckles.position.copy(knuckleLine);
    knuckles.rotation.set(0, -knuckleArc / R, 0);
    knuckles.scale.set(0.024, 0.024, 0.062);

    // The thumb reaches straight forward across the flight plate, ahead of the fingers.
    const thumbBase = fromWrist(0.025, 0.03, w.y + 0.02);
    const thumbMid = onTop(fromWrist(0.08, 0.04), 0.02);
    const thumbJoint = onTop(fromWrist(0.135, 0.038), 0.016);
    const thumbTip = onTop(fromWrist(0.185, 0.03), 0.013);
    thumb([thumbBase, thumbMid, thumbJoint, thumbTip]);

    // Index finger is nearest the thumb; the others follow around the rim behind it.
    fingers.forEach((finger, i) => {
      const arc = knuckleArc + 0.048 - i * 0.033;
      const reach = i === 3 ? 0.8 : 1;
      finger([
        at(0.016, rim - 0.014, arc),
        at(0.006, bottom - 0.008, arc),
        at(-0.026 * reach, bottom - 0.012, arc),
        at(-0.05 * reach, bottom + 0.004, arc),
      ]);
    });
    group.visible = true;
  }

  return {
    place,
    hide() { group.visible = false; },
  };
}
