import * as THREE from "three";

export const SANDBAG_SIZE = 0.2;

/** Draws the face of the sand bag, including the sponsor's name when there is one. */
export function drawSandbag(canvas: HTMLCanvasElement, sponsor: string) {
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#c9a66b";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "rgba(90, 60, 25, 0.18)";
  for (let i = 0; i < 900; i++) ctx.fillRect((i * 97) % 256, (i * 61 + (i >> 3) * 13) % 256, 2, 2);
  ctx.strokeStyle = "#7a5a2e";
  ctx.lineWidth = 5;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(22, 22, 212, 212);
  ctx.setLineDash([]);
  if (!sponsor) return;

  const words = sponsor.split(/\s+/);
  let rows = [sponsor];
  if (sponsor.length > 9 && words.length > 1) {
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
  const px = Math.min(72, 19000 / widest);
  const tall = px * 1.1 * rows.length;
  ctx.fillStyle = "#1f2933";
  ctx.beginPath();
  ctx.roundRect(30, 128 - tall / 2 - 16, 196, tall + 32, 14);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = font(px);
  rows.forEach((row, i) => ctx.fillText(row, 128, 128 + (i - (rows.length - 1) / 2) * px * 1.1));
}

/** A soft, square sand bag whose front faces local +Z. */
export function createSandbagModel(shadows: boolean) {
  const group = new THREE.Group();
  group.name = "sandbag";
  const geometry = new THREE.BoxGeometry(1, 1, 1, 10, 10, 6);
  const pos = geometry.getAttribute("position");
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).multiplyScalar(2);
    // Puff out the middle like a filled cloth pouch.
    const edge = Math.max(0, 1 - Math.max(Math.abs(p.x), Math.abs(p.y)) ** 2);
    const corner = 1 - 0.12 * (Math.abs(p.x) * Math.abs(p.y)) ** 2;
    pos.setXYZ(i, p.x * corner * SANDBAG_SIZE / 2, p.y * corner * SANDBAG_SIZE / 2, p.z * (0.018 + 0.035 * edge));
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
    puff(at: THREE.Vector3, amount: number) {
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
