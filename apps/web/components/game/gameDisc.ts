import * as THREE from "three";
import { renderSpinDye } from "@/lib/spinDye";
import { DISCS, flightFor, flightLabel, type DiscType, type ThrowSettings } from "@/lib/game/physics";

const SHAPES: Record<DiscType, { plate: number; depth: number; dome: number; edge: number }> = {
  Putter: { plate: 0.86, depth: 0.19, dome: 0.035, edge: 0.055 },
  Approach: { plate: 0.84, depth: 0.17, dome: 0.04, edge: 0.048 },
  Midrange: { plate: 0.80, depth: 0.15, dome: 0.055, edge: 0.040 },
  Fairway: { plate: 0.74, depth: 0.12, dome: 0.06, edge: 0.032 },
  Driver: { plate: 0.66, depth: 0.11, dome: 0.075, edge: 0.025 },
};

function createGeometry(type: DiscType) {
  const s = SHAPES[type];
  const top = 0.07;
  const shoulder = top - s.dome;
  const bottom = shoulder - s.depth;
  const points: Array<[number, number]> = [
    [0, top],
    [0.25, top - s.dome * 0.12],
    [0.48, top - s.dome * 0.45],
    [s.plate - 0.08, shoulder + 0.008],
    [s.plate, shoulder - 0.008],
    [s.plate + (1 - s.plate) * 0.5, shoulder - s.depth * 0.28],
    [0.985, shoulder - s.depth * 0.48],
    [1, shoulder - s.depth * 0.48 - s.edge * 0.45],
    [0.985, shoulder - s.depth * 0.48 - s.edge],
    [0.94, bottom + 0.008],
    [0.91, bottom],
    [0.885, bottom + 0.012],
    [s.plate - 0.015, shoulder - 0.045],
    [s.plate - 0.06, shoulder - 0.025],
    [0.4, top - 0.045],
    [0, top - 0.035],
  ];
  const curve = new THREE.CatmullRomCurve3(
    points.map(([r, y]) => new THREE.Vector3(r, y, 0)),
    false,
    "centripetal",
  );
  const sampled = curve.getPoints(120).reverse().map((p) => new THREE.Vector2(Math.max(0, Math.min(1, p.x)), p.y));
  const geometry = new THREE.LatheGeometry(sampled, 96);
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    if (normal.getY(i) < -0.2) uv.setXY(i, 0.02, 0.02);
    else uv.setXY(i, 0.5 + x * 0.5, 0.5 - z * 0.5);
  }
  geometry.scale(0.27, 0.27, 0.27);
  geometry.computeBoundingSphere();
  return geometry;
}

export function createGameDisc(shadows: boolean) {
  const group = new THREE.Group();
  group.rotation.order = "YXZ";
  const spinner = new THREE.Group();
  group.add(spinner);

  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const envCanvas = document.createElement("canvas");
  envCanvas.width = 256;
  envCanvas.height = 128;
  const envCtx = envCanvas.getContext("2d");
  if (envCtx) {
    const gradient = envCtx.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, "#8fb9df");
    gradient.addColorStop(0.45, "#f4f7fa");
    gradient.addColorStop(0.52, "#ffffff");
    gradient.addColorStop(0.6, "#526b43");
    gradient.addColorStop(1, "#263b22");
    envCtx.fillStyle = gradient;
    envCtx.fillRect(0, 0, 256, 128);
  }
  const environment = new THREE.CanvasTexture(envCanvas);
  environment.mapping = THREE.EquirectangularReflectionMapping;
  environment.colorSpace = THREE.SRGBColorSpace;

  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texture,
    roughness: 0.3,
    metalness: 0,
    clearcoat: 0.5,
    clearcoatRoughness: 0.2,
    envMap: environment,
    envMapIntensity: 0.2,
  });
  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(createGeometry("Driver"), material);
  mesh.castShadow = shadows;
  mesh.receiveShadow = shadows;
  spinner.add(mesh);

  const ghostMaterial = new THREE.MeshBasicMaterial({
    color: 0xe8f7ff,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ghostRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.27, 0.009, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false }),
  );
  ghostRing.rotation.x = Math.PI / 2;
  ghostRing.visible = false;
  spinner.add(ghostRing);

  let currentKey = "";
  let currentType: DiscType = "Driver";
  let spinDirection = 1;

  function setDisc(settings: ThrowSettings) {
    const ghost = Boolean(settings.needsDisc);
    const nextMaterial = ghost ? ghostMaterial : material;
    if (mesh.material !== nextMaterial) {
      mesh.material = nextMaterial;
      mesh.castShadow = !ghost && shadows;
      mesh.receiveShadow = !ghost && shadows;
    }
    ghostRing.visible = ghost;
    const disc = DISCS.find((d) => d.id === settings.discId) ?? DISCS[0];
    spinDirection = settings.style === "backhand" ? 1 : -1;
    const key = `${disc.id}-${settings.stability}-${settings.dye ? JSON.stringify(settings.dye) : ""}`;
    if (key === currentKey) return;
    currentKey = key;
    if (currentType !== disc.type) {
      mesh.geometry.dispose();
      mesh.geometry = createGeometry(disc.type);
      currentType = disc.type;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const base = new THREE.Color(settings.dye?.base ?? disc.color);
    ctx.fillStyle = settings.dye?.base ?? disc.color;
    ctx.fillRect(0, 0, 1024, 1024);

    if (settings.dye) {
      ctx.drawImage(renderSpinDye(settings.dye, 1024), 0, 0);
    } else {
      // Subtle swirls give the plastic a molded, premium finish.
      ctx.save();
      ctx.translate(512, 512);
      for (let i = 0; i < 36; i++) {
        ctx.rotate(Math.PI * 2 / 36);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(160, -100 - (i % 5) * 18, 340, 80, 520, -40 + (i % 7) * 15);
        ctx.strokeStyle = i % 2 ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.035)";
        ctx.lineWidth = 12 + (i % 4) * 9;
        ctx.stroke();
      }
      ctx.restore();
      }

    if (settings.dye && !settings.dye.showStamp) {
      texture.needsUpdate = true;
      return;
    }

    const luminance = base.r * 0.2126 + base.g * 0.7152 + base.b * 0.0722;
    const ink = luminance > 0.25 ? "rgba(24,35,43,0.88)" : "rgba(255,255,255,0.92)";
    const plate = SHAPES[disc.type].plate;
    const scale = Math.min(1, plate / 0.78);
    ctx.save();
    ctx.translate(512, 512);
    ctx.scale(scale, scale);
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 285, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 268, 0, Math.PI * 2);
    ctx.stroke();

    // Mountain and basket stamp.
    ctx.beginPath();
    ctx.moveTo(-205, 65);
    ctx.lineTo(-100, -75);
    ctx.lineTo(-35, -5);
    ctx.lineTo(65, -145);
    ctx.lineTo(205, 65);
    ctx.closePath();
    ctx.globalAlpha = 0.22;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, -115);
    ctx.lineTo(0, 75);
    ctx.moveTo(-65, -105);
    ctx.lineTo(65, -105);
    ctx.moveTo(-55, 5);
    ctx.lineTo(55, 5);
    ctx.lineTo(35, 30);
    ctx.lineTo(-35, 30);
    ctx.closePath();
    for (const x of [-55, -28, 0, 28, 55]) {
      ctx.moveTo(x, -100);
      ctx.lineTo(x * 0.45, 5);
    }
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 43px Arial, sans-serif";
    ctx.fillText("SPONSOR MY DISC GOLF", 0, -180, 340);
    ctx.font = `700 ${disc.type.length > 8 ? 57 : 66}px Arial, sans-serif`;
    ctx.fillText(disc.type.toUpperCase(), 0, 125, 410);
    ctx.font = "600 43px Arial, sans-serif";
    ctx.fillText(flightLabel(flightFor(disc, settings.stability)), 0, 190);
    ctx.restore();
    texture.needsUpdate = true;
  }

  return {
    group,
    setDisc,
    spin(delta: number, amount: number) {
      spinner.rotation.y += delta * amount * 22 * spinDirection;
    },
    dispose() {
      texture.dispose();
      environment.dispose();
      ghostMaterial.dispose();
      ghostRing.geometry.dispose();
      ghostRing.material.dispose();
    },
  };
}
