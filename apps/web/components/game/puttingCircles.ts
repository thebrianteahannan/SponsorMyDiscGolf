import * as THREE from "three";
import { FT, basketOf, type Hole, type Point } from "@/lib/game/holes";
import { formatDistance } from "@/lib/game/units";
import { hasTerrain, terrainHeight } from "@/lib/game/terrain";

export const PUTTING_CIRCLES = [
  { name: "Circle 2", label: "66 ft / 20 m", radius: 20, color: "#4cc9f0" },
  { name: "Circle 1", label: "33 ft / 10 m", radius: 10, color: "#3dff6e" },
  { name: "Bullseye", label: "5 ft / 1.5 m", radius: 5 * FT, color: "#ff5c5c" },
];

export function createPuttingCircles(scene: THREE.Scene, canvas: HTMLCanvasElement, hole: Hole) {
  const basket = basketOf(hole);
  const group = new THREE.Group();
  group.position.set(basket.x, 0.05, -basket.z);
  scene.add(group);

  PUTTING_CIRCLES.forEach((circle, i) => {
    const width = circle.name === "Bullseye" ? 0.12 : 0.22;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(circle.radius - width / 2, circle.radius + width / 2, 128),
      new THREE.MeshBasicMaterial({
        color: circle.color,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = i * 0.002;
    group.add(ring);
  });

  const bullseye = new THREE.Mesh(
    new THREE.CircleGeometry(5 * FT, 64),
    new THREE.MeshBasicMaterial({
      color: "#ff5c5c",
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  bullseye.rotation.x = -Math.PI / 2;
  group.add(bullseye);

  if (hasTerrain(hole)) {
    group.updateMatrix();
    for (const child of group.children) {
      const mesh = child as THREE.Mesh;
      const positions = mesh.geometry.attributes.position;
      mesh.updateMatrix();
      const matrix = group.matrix.clone().multiply(mesh.matrix);
      const inverse = matrix.clone().invert();
      const v = new THREE.Vector3();
      for (let i = 0; i < positions.count; i++) {
        v.fromBufferAttribute(positions, i).applyMatrix4(matrix);
        v.y += terrainHeight(hole, { x: v.x, z: -v.z });
        v.applyMatrix4(inverse);
        positions.setXYZ(i, v.x, v.y, v.z);
      }
      positions.needsUpdate = true;
      mesh.geometry.computeBoundingSphere();
      const material = mesh.material as THREE.MeshBasicMaterial;
      material.polygonOffset = true;
      material.polygonOffsetFactor = -2;
      material.polygonOffsetUnits = -4;
    }
  }

  const overlay = document.createElement("div");
  overlay.className = "pointer-events-none absolute right-2 top-[68px] z-[1] flex items-center gap-2 rounded-lg bg-desk/85 p-2 text-ink backdrop-blur sm:right-3";
  overlay.setAttribute("data-putting-circles", "");
  overlay.setAttribute("aria-label", "Distance circles around the basket");

  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "-25 -25 50 50");
  svg.setAttribute("class", "h-14 w-14 shrink-0 sm:h-[72px] sm:w-[72px]");
  svg.setAttribute("aria-hidden", "true");
  for (const circle of PUTTING_CIRCLES) {
    const c = document.createElementNS(ns, "circle");
    c.setAttribute("cx", "0");
    c.setAttribute("cy", "0");
    c.setAttribute("r", String(circle.radius));
    c.setAttribute("fill", circle.color);
    c.setAttribute("fill-opacity", circle.name === "Bullseye" ? "0.65" : "0.12");
    c.setAttribute("stroke", circle.color);
    c.setAttribute("stroke-width", "1.2");
    c.setAttribute("vector-effect", "non-scaling-stroke");
    svg.appendChild(c);
  }
  const marker = document.createElementNS(ns, "circle");
  marker.setAttribute("r", "2.3");
  marker.setAttribute("fill", "#ff5c8a");
  marker.setAttribute("stroke", "#fff");
  marker.setAttribute("stroke-width", "1");
  marker.setAttribute("vector-effect", "non-scaling-stroke");
  svg.appendChild(marker);

  const details = document.createElement("div");
  details.className = "text-[10px] leading-4 sm:text-xs";
  const status = document.createElement("div");
  status.className = "mb-0.5 font-semibold";
  details.appendChild(status);
  for (const circle of [...PUTTING_CIRCLES].reverse()) {
    const row = document.createElement("div");
    row.className = "flex items-center gap-1.5 whitespace-nowrap";
    const dot = document.createElement("span");
    dot.className = "inline-block h-2 w-2 shrink-0 rounded-full border";
    dot.style.borderColor = circle.color;
    dot.style.backgroundColor = circle.name === "Bullseye" ? circle.color : "transparent";
    const text = document.createElement("span");
    text.textContent = `${circle.name} · ${circle.label}`;
    row.append(dot, text);
    details.appendChild(row);
  }
  overlay.append(svg, details);
  (canvas.parentElement ?? document.body).appendChild(overlay);

  return {
    render(position: Point, aim: number) {
      const dx = position.x - basket.x;
      const dz = position.z - basket.z;
      const d = Math.hypot(dx, dz);
      const a = (aim * Math.PI) / 180;
      const right = dx * Math.cos(a) - dz * Math.sin(a);
      const forward = dx * Math.sin(a) + dz * Math.cos(a);
      const scale = d > 22.5 ? 22.5 / d : 1;
      marker.setAttribute("cx", (right * scale).toFixed(2));
      marker.setAttribute("cy", (-forward * scale).toFixed(2));
      const zone = PUTTING_CIRCLES.slice().reverse().find((c) => d <= c.radius);
      const text = `${formatDistance(d)} · ${zone ? zone.name : "Outside Circle 2"}`;
      if (status.textContent !== text) status.textContent = text;
    },
    dispose() {
      overlay.remove();
    },
  };
}
