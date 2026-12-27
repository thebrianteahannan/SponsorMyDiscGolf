import * as THREE from "three";
import { formatDistance } from "@/lib/game/units";
import { terrainHeight } from "@/lib/game/terrain";
import { basketOf, headingTo, holeLength, teeOf, type Hole, type Point } from "@/lib/game/holes";

export function createHoleTeeSign(hole: Hole) {
  const width = 1.05, height = 1.5;
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 1096;
  const ctx = canvas.getContext("2d")!;
  const W = canvas.width, H = canvas.height;

  function outline(inset: number) {
    ctx.beginPath();
    ctx.moveTo(inset, H - inset);
    ctx.lineTo(inset, 190);
    ctx.quadraticCurveTo(inset, 65 + inset, W / 2, inset);
    ctx.quadraticCurveTo(W - inset, 65 + inset, W - inset, 190);
    ctx.lineTo(W - inset, H - inset);
    ctx.closePath();
  }

  outline(0);
  ctx.fillStyle = "#6b4528";
  ctx.fill();
  outline(24);
  ctx.fillStyle = "#f1e4c3";
  ctx.fill();
  ctx.save();
  outline(24);
  ctx.clip();

  // Subtle wood grain.
  ctx.strokeStyle = "rgba(112, 76, 39, 0.09)";
  ctx.lineWidth = 3;
  for (let x = 30; x < W; x += 19) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 0; y <= H; y += 40) ctx.lineTo(x + Math.sin(y / 130 + x) * 5, y);
    ctx.stroke();
  }

  ctx.fillStyle = "#294b35";
  ctx.fillRect(0, 0, W, 300);
  ctx.restore();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const text = (value: string, x: number, y: number, size: number, color: string, maxWidth = 680) => {
    ctx.fillStyle = color;
    ctx.font = `bold ${size}px Georgia, serif`;
    ctx.fillText(value, x, y, maxWidth);
  };

  const named = hole.name.match(/(?:—\s*|\b)Hole\s+(\d+)\s*$/i);
  const number = named ? named[1] : "1";
  text("DISC GOLF", W / 2, 105, 43, "#f1e4c3");
  text(`HOLE ${number}`, W / 2, 207, 132, "#fff4d6");
  text(hole.name, W / 2, 345, 48, "#49321f", 660);

  const tee = teeOf(hole);
  const heading = hole.path.length > 1 ? headingTo(tee, hole.path[1]) : 0;
  const local = (p: Point) => {
    const dx = p.x - tee.x, dz = p.z - tee.z;
    return {
      x: dx * Math.cos(heading) - dz * Math.sin(heading),
      y: -(dx * Math.sin(heading) + dz * Math.cos(heading)),
    };
  };
  const path = hole.path.map(local);
  const minX = Math.min(...path.map((p) => p.x)), maxX = Math.max(...path.map((p) => p.x));
  const minY = Math.min(...path.map((p) => p.y)), maxY = Math.max(...path.map((p) => p.y));
  const map = { x: 65, y: 390, w: 638, h: 450 };
  const scale = Math.min((map.h - 100) / Math.max(1, maxY - minY), (map.w - 180) / Math.max(1, maxX - minX));
  const project = (p: Point) => {
    const q = local(p);
    return {
      x: map.x + map.w / 2 + (q.x - (minX + maxX) / 2) * scale,
      y: map.y + map.h / 2 + (q.y - (minY + maxY) / 2) * scale,
    };
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(map.x, map.y, map.w, map.h);
  ctx.clip();
  ctx.fillStyle = "#c6ce9e";
  ctx.fillRect(map.x, map.y, map.w, map.h);

  const line = () => {
    ctx.beginPath();
    hole.path.forEach((p, i) => {
      const q = project(p);
      if (i === 0) ctx.moveTo(q.x, q.y);
      else ctx.lineTo(q.x, q.y);
    });
  };
  line();
  ctx.strokeStyle = "#e8dfb8";
  ctx.lineWidth = Math.max(45, hole.fairwayWidth * scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();

  for (const water of hole.water) {
    ctx.beginPath();
    const c = Math.cos(water.rotation), s = Math.sin(water.rotation);
    for (let i = 0; i <= 40; i++) {
      const a = i / 40 * Math.PI * 2;
      const u = Math.cos(a) * water.rx, v = Math.sin(a) * water.rz;
      const q = project({ x: water.x + u * c + v * s, z: water.z - u * s + v * c });
      if (i === 0) ctx.moveTo(q.x, q.y);
      else ctx.lineTo(q.x, q.y);
    }
    ctx.closePath();
    ctx.fillStyle = "#659da3";
    ctx.fill();
  }

  for (const tree of hole.trees) {
    const q = project(tree);
    if (q.x < map.x - 20 || q.x > map.x + map.w + 20 || q.y < map.y - 20 || q.y > map.y + map.h + 20) continue;
    const r = 7 * tree.scale;
    ctx.fillStyle = tree.pine ? "#315c3b" : "#527d43";
    ctx.beginPath();
    if (tree.pine) {
      ctx.moveTo(q.x, q.y - r * 1.4);
      ctx.lineTo(q.x + r, q.y + r);
      ctx.lineTo(q.x - r, q.y + r);
      ctx.closePath();
    } else {
      ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  line();
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = "#6b4528";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.setLineDash([]);

  const start = project(tee);
  ctx.fillStyle = "#49321f";
  ctx.fillRect(start.x - 10, start.y - 18, 20, 36);

  const end = project(basketOf(hole));
  ctx.strokeStyle = "#8d3025";
  ctx.fillStyle = "#8d3025";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(end.x, end.y + 22);
  ctx.lineTo(end.x, end.y - 23);
  ctx.moveTo(end.x - 17, end.y - 20);
  ctx.lineTo(end.x + 17, end.y - 20);
  ctx.lineTo(end.x + 12, end.y + 8);
  ctx.lineTo(end.x - 12, end.y + 8);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = "#6b4528";
  ctx.lineWidth = 6;
  ctx.strokeRect(map.x, map.y, map.w, map.h);

  text("PAR", 225, 885, 40, "#49321f");
  text("DISTANCE", 535, 885, 40, "#49321f");
  text(String(hole.par), 225, 950, 88, "#294b35");
  text(formatDistance(holeLength(hole)).toUpperCase(), 535, 950, 80, "#294b35", 300);
  ctx.beginPath();
  ctx.moveTo(W / 2, 870);
  ctx.lineTo(W / 2, 990);
  ctx.stroke();

  let layout = "Straight";
  if (hole.path.length > 2) {
    let turn = headingTo(hole.path[hole.path.length - 2], basketOf(hole)) - heading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (Math.abs(turn) > 0.08) layout = turn > 0 ? "Dogleg right" : "Dogleg left";
  }
  const details = [layout, `${formatDistance(hole.fairwayWidth)} fairway`];
  if (hole.water.length) details.push("Water hazard");
  text(details.join("  ·  "), W / 2, 1030, 32, "#49321f", 660);

  outline(34);
  ctx.strokeStyle = "#8a6039";
  ctx.lineWidth = 5;
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const holder = new THREE.Group();
  holder.name = "hole-tee-sign";
  const right = -1.65, forward = 2.0, center = 1.2;
  const x = tee.x + Math.cos(heading) * right + Math.sin(heading) * forward;
  const z = tee.z - Math.sin(heading) * right + Math.cos(heading) * forward;
  const viewer = { x: tee.x - Math.sin(heading) * 7, z: tee.z - Math.cos(heading) * 7 };
  holder.position.set(x, center + terrainHeight(hole, { x, z }), -z);
  holder.rotation.y = Math.atan2(viewer.x - x, -(viewer.z - z));

  const face = new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.5 });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(width, height), face);
  front.position.z = 0.055;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(width, height), face);
  back.rotation.y = Math.PI;
  back.position.z = -0.055;

  const shape = new THREE.Shape();
  const sx = (v: number) => (v / W - 0.5) * width;
  const sy = (v: number) => (0.5 - v / H) * height;
  shape.moveTo(sx(4), sy(H - 4));
  shape.lineTo(sx(4), sy(190));
  shape.quadraticCurveTo(sx(4), sy(65), sx(W / 2), sy(4));
  shape.quadraticCurveTo(sx(W - 4), sy(65), sx(W - 4), sy(190));
  shape.lineTo(sx(W - 4), sy(H - 4));
  shape.closePath();
  const backingGeometry = new THREE.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: false, curveSegments: 16 });
  backingGeometry.translate(0, 0, -0.045);
  const wood = new THREE.MeshStandardMaterial({ color: "#6b4528", roughness: 0.95 });
  const backing = new THREE.Mesh(backingGeometry, wood);
  const support = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.2, 0.16), wood);
  support.position.set(0, -center + 0.6, -0.1);
  for (const mesh of [backing, support]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  holder.userData.sign = { material: face, label: "Hole information" };
  holder.add(backing, front, back, support);
  return holder;
}
