import * as THREE from "three";

export const SANDBAG_SIZE = 0.14;
const SANDBAG_WIDTH = 0.22;

/** Draws the face of the sand bag, including the sponsor's name when there is one. */
export function drawSandbag(canvas: HTMLCanvasElement, sponsor: string) {
  const w = 400, h = 256;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#c9a66b";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(90, 60, 25, 0.18)";
  for (let i = 0; i < 1400; i++) ctx.fillRect((i * 97) % w, (i * 61 + (i >> 3) * 13) % 256, 2, 2);
  ctx.strokeStyle = "#7a5a2e";
  ctx.lineWidth = 5;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(20, 20, w - 40, h - 40);
  ctx.setLineDash([]);
  if (!sponsor) return;

  const words = sponsor.split(/\s+/);
  let rows = [sponsor];
  if (sponsor.length > 14 && words.length > 1) {
    let best = 1;
    let gap = Infinity;
    for (let i = 1; i < words.length; i++) {
      const diff = Math.abs(words.slice(0, i).join(" ").length - words.slice(i).join(" ").length);
      if (diff < gap) { gap = diff; best = i; }
    }
    rows = [words.slice(0, best).join(" "), words.slice(best).join(" ")];
  }
  const font = (px: number) => `800 ${px}px Arial, Helvetica, sans-serif`;
  ctx.font = font(100);
  const widest = Math.max(...rows.map((row) => ctx.measureText(row).width));
  const px = Math.min(72, 32000 / widest);
  const tall = px * 1.1 * rows.length;
  ctx.fillStyle = "#1f2933";
  ctx.beginPath();
  ctx.roundRect(32, h / 2 - tall / 2 - 16, w - 64, tall + 32, 14);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = font(px);
  rows.forEach((row, i) => ctx.fillText(row, w / 2, h / 2 + (i - (rows.length - 1) / 2) * px * 1.1));
}

/** A flat, rectangular sand bag whose front faces local +Z. */
export function createSandbagModel(shadows: boolean) {
  const group = new THREE.Group();
  group.name = "sandbag";
  const geometry = new THREE.BoxGeometry(1, 1, 1, 12, 8, 2);
  const pos = geometry.getAttribute("position");
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).multiplyScalar(2);
    // A thin cloth pouch with sewn edges and a slight fill in the middle.
    const edge = Math.max(0, 1 - Math.max(Math.abs(p.x), Math.abs(p.y)) ** 3);
    const corner = 1 - 0.06 * (Math.abs(p.x) * Math.abs(p.y)) ** 2;
    pos.setXYZ(i, p.x * corner * SANDBAG_WIDTH / 2, p.y * corner * SANDBAG_SIZE / 2, p.z * (0.004 + 0.012 * edge));
  }
  geometry.computeVertexNormals();
  const canvas = document.createElement("canvas");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshStandardMaterial({ map: texture, roughness: 1 });
  const side = new THREE.MeshStandardMaterial({ color: "#b8935a", roughness: 1 });
  const mesh = new THREE.Mesh(geometry, [side, side, side, side, face, face]);
  mesh.castShadow = shadows;
  group.add(mesh);

  const count = 120;
  const dustGeometry = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const dot = document.createElement("canvas");
  dot.width = dot.height = 32;
  const dctx = dot.getContext("2d");
  if (dctx) {
    const g = dctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    dctx.fillStyle = g;
    dctx.fillRect(0, 0, 32, 32);
  }
  const dotTexture = new THREE.CanvasTexture(dot);
  const dustMaterial = new THREE.PointsMaterial({
    color: "#fff1d0", size: 0.1, map: dotTexture, transparent: true, opacity: 0.95, depthWrite: false,
  });
  const dust = new THREE.Points(dustGeometry, dustMaterial);
  dust.frustumCulled = false;
  dust.visible = false;
  const particles = Array.from({ length: count }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 }));
  let next = 0;
  let sponsor: string | null = null;

  return {
    group,
    dust,
    setSponsor(value: string) {
      if (value === sponsor) return;
      sponsor = value;
      drawSandbag(canvas, value);
      texture.needsUpdate = true;
    },
    puff(at: THREE.Vector3, amount: number, color = "#fff1d0") {
      dustMaterial.color.set(color);
      for (let i = 0; i < amount; i++) {
        const particle = particles[next++ % count];
        particle.p.copy(at).add(new THREE.Vector3((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.12));
        particle.v.set((Math.random() - 0.5) * 0.6, Math.random() * 0.25, (Math.random() - 0.5) * 0.6);
        particle.life = 0.7 + Math.random() * 0.6;
      }
    },
    updateDust(delta: number) {
      let alive = false;
      particles.forEach((particle, i) => {
        particle.life -= delta;
        if (particle.life > 0) {
          alive = true;
          particle.v.y -= 0.35 * delta;
          particle.p.addScaledVector(particle.v, delta);
          particle.p.toArray(positions, i * 3);
        } else {
          positions[i * 3 + 1] = -1000;
        }
      });
      dustGeometry.attributes.position.needsUpdate = true;
      dust.visible = alive;
    },
    clearDust() {
      particles.forEach((particle) => { particle.life = 0; });
      dust.visible = false;
    },
    dispose() {
      group.removeFromParent();
      dust.removeFromParent();
      geometry.dispose();
      face.dispose();
      side.dispose();
      texture.dispose();
      dustGeometry.dispose();
      dustMaterial.dispose();
      dotTexture.dispose();
    },
  };
}
