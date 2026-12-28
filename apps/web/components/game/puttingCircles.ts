import * as THREE from "three";
import { FT, basketOf, type Hole, type Point } from "@/lib/game/holes";
import { formatDistance } from "@/lib/game/units";
import { hasTerrain, terrainHeight } from "@/lib/game/terrain";
import { basketLift } from "@/lib/game/raisedBasket";

export const PUTTING_CIRCLES = [
  { name: "Circle 2", label: "66 ft / 20 m", radius: 20, color: "#4cc9f0" },
  { name: "Circle 1", label: "32 ft / 10 m", radius: 10, color: "#3dff6e" },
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

  const parent = canvas.parentElement ?? document.body;
  const labelsRoot = document.createElement("div");
  labelsRoot.style.cssText = "position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:1;";
  labelsRoot.setAttribute("data-putting-circle-labels", "");
  parent.appendChild(labelsRoot);

  const labels = PUTTING_CIRCLES.map((circle, i) => ({ circle, i }))
    .filter(({ circle }) => circle.name !== "Bullseye")
    .map(({ circle, i }) => {
      const el = document.createElement("div");
      el.textContent = `${circle.name} · ${circle.label}`;
      el.setAttribute("data-circle-label", circle.name);
      el.hidden = true;
      el.style.cssText = `position:absolute;left:0;top:0;transform:translate(-50%,-50%);white-space:nowrap;padding:2px 7px;border:1px solid ${circle.color};border-radius:6px;background:rgba(10,20,16,.88);color:${circle.color};font-size:12px;font-weight:600;line-height:16px;`;
      labelsRoot.appendChild(el);
      const points = Array.from({ length: 128 }, (_, j) => {
        const angle = j / 128 * Math.PI * 2;
        const x = basket.x + Math.cos(angle) * circle.radius;
        const z = basket.z + Math.sin(angle) * circle.radius;
        return new THREE.Vector3(x, 0.05 + i * 0.002 + terrainHeight(hole, { x, z }), -z);
      });
      return { el, circle, points, previous: -1, width: 0, height: 0, compact: false };
    });

  const projected = new THREE.Vector3();
  let lastLayout = 0;
  let obstacles: { left: number; right: number; top: number; bottom: number }[] = [];

  function renderLabels(camera: THREE.PerspectiveCamera, position: Point, lie: Point) {
    const rect = canvas.getBoundingClientRect();
    const width = rect.width, height = rect.height;
    if (!width || !height) return;
    camera.updateMatrixWorld();

    const now = performance.now();
    if (now - lastLayout > 250) {
      lastLayout = now;
      const root = canvas.closest("[data-game=scene]")?.parentElement ?? parent;
      obstacles = [];
      const elements = new Set<Element>([
        ...root.querySelectorAll('[data-game="skills"], [data-game="menu-links"], [data-game-popup], [data-game="score"], [data-game="wind"], [data-game="camera"], [data-game="result"], [data-putting-circles], [aria-label="Launch angle and power"], [data-camera-tilt] > button, [data-camera-tilt] > [role="group"]'),
        ...document.querySelectorAll('[data-game="score"]'),
      ]);
      for (const element of elements) {
        const r = element.getBoundingClientRect();
        if (r.width && r.height) obstacles.push({
          left: r.left - rect.left, right: r.right - rect.left,
          top: r.top - rect.top, bottom: r.bottom - rect.top,
        });
      }
    }

    const blocked = [...obstacles];
    projected.set(position.x, terrainHeight(hole, position) + 1, -position.z).project(camera);
    if (projected.z >= -1 && projected.z <= 1) {
      const px = (projected.x + 1) / 2 * width;
      const py = (1 - projected.y) / 2 * height;
      const distance = camera.position.distanceTo(new THREE.Vector3(position.x, terrainHeight(hole, position) + 1, -position.z));
      const size = Math.min(height * 0.4, height / Math.max(1, distance) * 0.9 * camera.zoom);
      blocked.push({ left: px - size * 0.45, right: px + size * 0.3, top: py - size * 0.65, bottom: py + size * 0.65 });
    }

    const basketBase = new THREE.Vector3(basket.x, terrainHeight(hole, basket), -basket.z);
    const basketTop = basketBase.clone();
    basketTop.y += 1.5 + basketLift(hole);
    basketBase.project(camera);
    basketTop.project(camera);
    if (basketBase.z >= -1 && basketBase.z <= 1) {
      const bx = (basketBase.x + 1) / 2 * width;
      const by = (1 - basketBase.y) / 2 * height;
      const ty = (1 - basketTop.y) / 2 * height;
      const half = Math.max(12, Math.abs(by - ty) * 0.3);
      blocked.push({ left: bx - half, right: bx + half, top: Math.min(by, ty) - 4, bottom: Math.max(by, ty) + 4 });
    }

    labels.forEach((label, index) => {
      const { el } = label;
      if (Math.hypot(lie.x - basket.x, lie.z - basket.z) > label.circle.radius + 10) {
        el.hidden = true;
        label.previous = -1;
        return;
      }
      const compact = width < 600;
      if (!label.width || label.compact !== compact) {
        label.compact = compact;
        el.hidden = false;
        if (compact) {
          const name = document.createElement("div");
          name.textContent = label.circle.name;
          const distance = document.createElement("div");
          distance.textContent = label.circle.label;
          el.replaceChildren(name, distance);
          el.style.textAlign = "center";
          el.style.fontSize = "11px";
          el.style.lineHeight = "14px";
        } else {
          el.textContent = `${label.circle.name} · ${label.circle.label}`;
          el.style.fontSize = "12px";
          el.style.lineHeight = "16px";
        }
        label.width = el.offsetWidth;
        label.height = el.offsetHeight;
      }
      const hw = label.width / 2, hh = label.height / 2;
      let best = -1, bestScore = Infinity, bestX = 0, bestY = 0;
      // Place the two labels on opposite sides of the approach to the basket.
      const preferredX = width * (index === 0 ? 0.32 : 0.68);

      label.points.forEach((point, j) => {
        projected.copy(point).project(camera);
        if (projected.z < -1 || projected.z > 1) return;
        const x = (projected.x + 1) / 2 * width;
        const y = (1 - projected.y) / 2 * height;
        if (x - hw < 6 || x + hw > width - 6 || y - hh < 6 || y + hh > height - 6) return;

        let score = Math.abs(x - preferredX) / width + camera.position.distanceTo(point) / 100;
        for (const b of blocked) {
          if (x + hw > b.left && x - hw < b.right && y + hh > b.top && y - hh < b.bottom) score += 10;
        }
        if (label.previous >= 0) {
          const delta = Math.abs(j - label.previous);
          score += Math.min(delta, label.points.length - delta) / label.points.length * 0.5;
        }
        if (score < bestScore) {
          bestScore = score;
          best = j;
          bestX = x;
          bestY = y;
        }
      });

      label.previous = best;
      el.hidden = best < 0;
      if (best >= 0) {
        el.style.left = `${canvas.offsetLeft + bestX}px`;
        el.style.top = `${canvas.offsetTop + bestY}px`;
        blocked.push({ left: bestX - hw - 4, right: bestX + hw + 4, top: bestY - hh - 4, bottom: bestY + hh + 4 });
      }
    });
  }

  return {
    render(position: Point, aim: number, camera: THREE.PerspectiveCamera, lie: Point = position, hideLabels = false) {
      labelsRoot.style.visibility = hideLabels ? "hidden" : "";
      renderLabels(camera, position, lie);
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
      labelsRoot.remove();
    },
  };
}
