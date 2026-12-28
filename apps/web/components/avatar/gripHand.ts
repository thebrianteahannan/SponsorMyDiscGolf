import * as THREE from "three";
import type { AvatarModel } from "./avatarModel";
import { createBackhandGrip } from "./backhandGrip";

const UP = new THREE.Vector3(0, 1, 0);

export function createGripHand(model: AvatarModel, hand: THREE.Mesh, shadows: boolean) {
  const group = new THREE.Group();
  group.name = "disc-grip";
  group.visible = false;
  model.group.add(group);

  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 10);
  const sphere = new THREE.SphereGeometry(1, 12, 8);

  function joint(radius: number) {
    const m = new THREE.Mesh(sphere, hand.material);
    m.scale.setScalar(radius);
    m.castShadow = shadows;
    group.add(m);
    return m;
  }

  function chain(count: number, radius: number) {
    const joints = Array.from({ length: count }, () => joint(radius));
    const links = Array.from({ length: count - 1 }, () => {
      const m = new THREE.Mesh(cylinder, hand.material);
      m.castShadow = shadows;
      group.add(m);
      return m;
    });
    return (points: THREE.Vector3[], visible = true) => {
      joints.forEach((j, i) => {
        j.visible = visible;
        if (visible) j.position.copy(points[i]);
      });
      links.forEach((link, i) => {
        link.visible = visible;
        if (!visible) return;
        const dir = points[i + 1].clone().sub(points[i]);
        link.position.copy(points[i]).addScaledVector(dir, 0.5);
        link.scale.set(radius, dir.length(), radius);
        link.quaternion.setFromUnitVectors(UP, dir.normalize());
      });
    };
  }

  const wrist = chain(2, 0.043);
  const palm = new THREE.Mesh(sphere, hand.material);
  palm.castShadow = shadows;
  group.add(palm);
  const thumb = chain(4, 0.021);
  const fingers = Array.from({ length: 4 }, (_, i) => chain(4, i === 3 ? 0.014 : 0.017));

  const backhand = createBackhandGrip(model.group, hand.material as THREE.Material, shadows);

  function hide() {
    group.visible = false;
    backhand.hide();
    hand.visible = true;
  }

  return {
    hide,
    show(disc: THREE.Group, forehand: boolean, power = false) {
      model.group.updateMatrixWorld(true);
      disc.updateMatrixWorld(true);
      if (power && !forehand) {
        group.visible = false;
        backhand.place(disc, hand);
        hand.visible = false;
        return;
      }
      backhand.hide();
      const center = disc.getWorldPosition(new THREE.Vector3());
      const wristWorld = hand.getWorldPosition(new THREE.Vector3());
      const normal = UP.clone().applyQuaternion(disc.getWorldQuaternion(new THREE.Quaternion())).normalize();
      const outward = wristWorld.clone().sub(center);
      outward.addScaledVector(normal, -outward.dot(normal)).normalize();
      const tangent = new THREE.Vector3().crossVectors(outward, normal).normalize();
      const radius = 0.27 * disc.scale.x;
      const s = disc.scale.x;

      // The group shares the disc's orientation; local +X points out from the rim.
      group.position.copy(model.group.worldToLocal(center.clone()));
      const worldRotation = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(outward, normal, tangent),
      );
      group.quaternion.copy(model.group.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(worldRotation));
      group.updateMatrixWorld(true);

      const p = (x: number, y: number, z: number) => new THREE.Vector3(radius + x, y * s, z);
      const w = group.worldToLocal(wristWorld.clone());

      wrist([w, p(0.045, -0.018, 0)]);
      palm.position.copy(p(0.043, -0.020, 0));
      palm.scale.set(0.038, 0.043, 0.073);

      // Backhand: thumb rests on top while four fingers curl under the rim.
      const side = forehand ? 1 : -1;
      thumb([
        p(0.055, -0.015, side * 0.025),
        p(0.020, 0.005, side * 0.015),
        p(-0.035, 0.010, side * 0.005),
        p(-0.095, 0.019, 0),
      ]);
      fingers.forEach((finger, i) => {
        const z = side * (0.054 - i * 0.036);
        const visible = !forehand || i < 2;
        finger([
          p(0.055, -0.012, z),
          p(0.030, -0.040, z * 1.1),
          p(-0.010, -0.047, z * 1.1),
          p(-0.040, -0.036, z),
        ], visible);
      });

      group.visible = true;
      hand.visible = false;
    },
  };
}
