import * as THREE from "three";
import { holeBounds, type Hole, type Point } from "@/lib/game/holes";
import { hasTerrain, terrainHeight } from "@/lib/game/terrain";

/** Raise every vertex of a ground surface to follow the hole's terrain. */
export function drape(mesh: THREE.Mesh, hole: Hole) {
  if (!hasTerrain(hole)) return;
  mesh.updateMatrix();
  const inverse = mesh.matrix.clone().invert();
  const positions = mesh.geometry.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    v.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrix);
    v.y += terrainHeight(hole, { x: v.x, z: -v.z });
    v.applyMatrix4(inverse);
    positions.setXYZ(i, v.x, v.y, v.z);
  }
  positions.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingBox();
  mesh.geometry.computeBoundingSphere();
}

function axis(min: number, max: number, center: number) {
  const values: number[] = [];
  const lo = min - 30, hi = max + 30;
  for (const d of [800, 500, 300, 180, 100, 50, 20]) {
    if (center - d < lo - 1) values.push(center - d);
  }
  const step = Math.max(2, (hi - lo) / 180);
  const count = Math.ceil((hi - lo) / step);
  for (let i = 0; i <= count; i++) values.push(lo + (hi - lo) * i / count);
  for (const d of [20, 50, 100, 180, 300, 500, 800]) {
    if (center + d > hi + 1) values.push(center + d);
  }
  return values;
}

export function applyTerrain(scene: THREE.Scene, hole: Hole, ground: THREE.Mesh, fairwayMaterial: THREE.Material) {
  if (!hasTerrain(hole)) return;
  const b = holeBounds(hole);
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const xs = axis(b.minX, b.maxX, cx), zs = axis(b.minZ, b.maxZ, cz);
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let j = 0; j < zs.length; j++) {
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i], z = zs[j];
      positions.push(x, terrainHeight(hole, { x, z }) - 0.02, -z);
      uvs.push((x - cx + 800) / 1600, (z - cz + 800) / 1600);
      if (i < xs.length - 1 && j < zs.length - 1) {
        const a = j * xs.length + i, c = a + xs.length;
        indices.push(a, a + 1, c, a + 1, c + 1, c);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  ground.geometry.dispose();
  ground.geometry = geometry;
  ground.position.set(0, 0, 0);
  ground.rotation.set(0, 0, 0);

  fairwayMaterial.polygonOffset = true;
  fairwayMaterial.polygonOffsetFactor = -1;
  fairwayMaterial.polygonOffsetUnits = -2;

  for (const object of [...scene.children]) {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || mesh === ground) continue;
    if (mesh.material === fairwayMaterial) {
      if (mesh.geometry instanceof THREE.PlaneGeometry) {
        const { width, height } = mesh.geometry.parameters;
        const next = new THREE.PlaneGeometry(width, height, Math.ceil(width / 2), Math.ceil(height / 2));
        const uv = next.attributes.uv;
        for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * width / 8, uv.getY(j) * height / 8);
        next.rotateX(-Math.PI / 2);
        mesh.geometry.dispose();
        mesh.geometry = next;
      } else if (mesh.geometry instanceof THREE.CircleGeometry) {
        const radius = mesh.geometry.parameters.radius;
        const next = subdividedCircle(radius, Math.max(4, Math.ceil(radius / 2)), 48);
        const uv = next.attributes.uv;
        for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * hole.fairwayWidth / 8, uv.getY(j) * hole.fairwayWidth / 8);
        mesh.geometry.dispose();
        mesh.geometry = next;
      }
      drape(mesh, hole);
    }
  }
}

export function subdividedCircle(radius: number, rings: number, segments: number) {
  const positions = [0, 0, 0], uvs = [0.5, 0.5], indices: number[] = [];
  for (let r = 1; r <= rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = s / segments * Math.PI * 2;
      const x = Math.cos(a) * r / rings, y = Math.sin(a) * r / rings;
      positions.push(x * radius, y * radius, 0);
      uvs.push(x * 0.5 + 0.5, y * 0.5 + 0.5);
    }
  }
  for (let s = 0; s < segments; s++) indices.push(0, 1 + s, 1 + (s + 1) % segments);
  for (let r = 1; r < rings; r++) {
    for (let s = 0; s < segments; s++) {
      const a = 1 + (r - 1) * segments + s;
      const b = 1 + (r - 1) * segments + (s + 1) % segments;
      const c = a + segments, d = b + segments;
      indices.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** Place a flat ring on the terrain and align it with the local slope. */
export function placeOnTerrain(object: THREE.Object3D, hole: Hole, p: Point, offset: number) {
  object.position.set(p.x, terrainHeight(hole, p) + offset, -p.z);
  if (!hasTerrain(hole)) return;
  const dx = terrainHeight(hole, { x: p.x + 0.5, z: p.z }) - terrainHeight(hole, { x: p.x - 0.5, z: p.z });
  const dz = terrainHeight(hole, { x: p.x, z: p.z + 0.5 }) - terrainHeight(hole, { x: p.x, z: p.z - 0.5 });
  const normal = new THREE.Vector3(-dx, 1, dz).normalize();
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
}
