import * as THREE from "three";
import type { Avatar } from "@/lib/game/avatar";

export function addFacialHair(
  head: THREE.Group,
  avatar: Avatar,
  add: (parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => THREE.Mesh,
  smile: THREE.Mesh,
) {
  const style = avatar.facialHair ?? "none";
  if (style === "none") return;

  const surface = (x: number, y: number) =>
    -0.16 * Math.sqrt(Math.max(0, 1 - (x / 0.16) ** 2 - (y / 0.19) ** 2));

  const patch = (color: string, sx: number, sy: number, sz: number, x: number, y: number, offset = 0.005) => {
    const mesh = add(head, new THREE.SphereGeometry(1, 20, 16), color, x, y, surface(x, y) - offset);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  };

  if (style === "stubble" || style === "beard" || style === "full") {
    const full = style === "full";
    const stubble = style === "stubble";
    const color = stubble
      ? `#${new THREE.Color(avatar.skin).lerp(new THREE.Color(avatar.hair), 0.38).getHexString()}`
      : avatar.hair;
    const thickness = stubble ? 0.003 : full ? 0.018 : 0.011;
    const cols = 40;
    const rows = 14;
    const positions: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= cols; i++) {
      const u = (i / cols) * 2 - 1;
      const side = Math.abs(u);
      const angle = u * 1.65;
      const top = -0.06 + 0.075 * Math.pow(side, 1.5);
      const bottom = -0.189;
      for (let j = 0; j <= rows; j++) {
        const v = j / rows;
        const y = top + (bottom - top) * v;
        const radius = Math.sqrt(Math.max(0, 1 - (y / 0.19) ** 2));
        const edge = Math.min(1, (1 - side) * 8);
        const depth = thickness * (0.35 + 0.65 * edge);
        let px = (0.16 + depth) * radius * Math.sin(angle);
        let py = y * (0.19 + depth) / 0.19;
        let pz = -(0.16 + depth) * radius * Math.cos(angle);
        if (full) {
          const center = 1 - side * side;
          py -= 0.085 * v * v * center;
          pz -= 0.025 * Math.sin(v * Math.PI) * center;
          px *= 1 + 0.03 * center;
        }
        positions.push(px, py, pz);
      }
    }
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const a = i * (rows + 1) + j;
        const b = a + rows + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const beard = add(head, geometry, color, 0, 0, 0);
    // The shared hair material is only used on closed meshes otherwise.
    (beard.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;

    if (!stubble) {
      smile.position.z -= full ? 0.043 : 0.027;
    }
  }

  if (style === "goatee") {
    patch(avatar.hair, 0.047, 0.036, 0.022, 0, -0.143, 0.008);
    for (const side of [-1, 1]) {
      const points = [
        new THREE.Vector3(side * 0.061, -0.058, 0),
        new THREE.Vector3(side * 0.062, -0.085, 0),
        new THREE.Vector3(side * 0.052, -0.115, 0),
        new THREE.Vector3(side * 0.030, -0.140, 0),
      ];
      for (const p of points) p.z = surface(p.x, p.y) - 0.006;
      add(head, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 16, 0.012, 8, false), avatar.hair, 0, 0, 0);
    }
  }

  if (style !== "stubble") {
    for (const side of [-1, 1]) {
      const mustache = patch(
        avatar.hair,
        style === "handlebar" ? 0.047 : 0.039,
        0.015,
        0.016,
        side * 0.032,
        -0.052,
        style === "full" ? 0.018 : 0.01,
      );
      mustache.rotation.z = style === "handlebar" ? side * 0.15 : -side * 0.2;
      if (style === "handlebar") {
        patch(avatar.hair, 0.014, 0.025, 0.014, side * 0.078, -0.037, 0.012);
      }
    }
  }
}
