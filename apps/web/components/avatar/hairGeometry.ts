import * as THREE from "three";

/** Hair that covers the top, sides, and back of the head while leaving the forehead visible. */
export function createHairWithoutBangs() {
  const cols = 48;
  const rows = 16;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= cols; i++) {
    const angle = (i / cols) * Math.PI * 2;
    const front = Math.cos(angle);
    const hairline = front >= 0
      ? 0.045 + 0.098 * Math.pow(front, 1.3)
      : 0.045 + 0.045 * front;
    const end = Math.acos(hairline / 0.202);
    for (let j = 0; j <= rows; j++) {
      const theta = (j / rows) * end;
      positions.push(
        0.171 * Math.sin(theta) * Math.sin(angle),
        0.202 * Math.cos(theta),
        -0.172 * Math.sin(theta) * Math.cos(angle),
      );
    }
  }

  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const a = i * (rows + 1) + j;
      const b = a + rows + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
