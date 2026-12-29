import * as THREE from "three";
import { localPlace, nearestHorizon, sunPosition } from "@/lib/game/daylight";
import { basketOf, headingTo, teeOf, type Hole } from "@/lib/game/holes";
import { treeShape } from "@/lib/game/treeCollision";
import { weatherFor } from "@/lib/game/weather";
import { WEATHER_LOOKS } from "./sceneWeather";

const RAD = Math.PI / 180;
/** Sky colors are written straight to the screen by the sky shader. */
const raw = (hex: number) => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);
const skyFog = (c: THREE.Color, out: THREE.Color) => out.setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace);
const smooth = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b);

type Look = { at: number; zenith: THREE.Color; horizon: THREE.Color; glow: THREE.Color; glowAmt: number; cloud: THREE.Color; light: THREE.Color; sun: number; sky: THREE.Color; bounce: THREE.Color; hemi: number; shade: number };
const look = (at: number, zenith: number, horizon: number, glow: number, glowAmt: number, cloud: number, light: number, sun: number, sky: number, bounce: number, hemi: number, shade: number): Look => ({
  at, zenith: raw(zenith), horizon: raw(horizon), glow: raw(glow), glowAmt, cloud: raw(cloud), light: new THREE.Color(light), sun, sky: new THREE.Color(sky), bounce: new THREE.Color(bounce), hemi, shade,
});

const SHADER_HEAD = `
uniform float dayOn;
uniform vec3 sunDir;
uniform vec3 sunTint;
uniform vec3 glowTint;
uniform vec3 cloudTint;
uniform vec3 moonDir;
uniform float sunOn;
uniform float glowOn;
uniform float starsOn;
uniform float moonOn;
`;

const SHADER_BODY = `
  if (dayOn > 0.5) {
    float toward = max(dot(dir, sunDir), 0.0);
    vec2 flatDir = normalize(dir.xz + vec2(1e-5));
    vec2 flatSun = normalize(sunDir.xz + vec2(1e-5));
    float side = dot(flatDir, flatSun) * 0.5 + 0.5;
    float band = exp(-max(h, 0.0) * 5.5) * smoothstep(-0.1, 0.0, h);
    sky = mix(sky, glowTint, clamp(band * (0.2 + 0.8 * pow(side, 3.0)) * glowOn, 0.0, 1.0));
    sky += glowTint * pow(toward, 12.0) * 0.22 * glowOn * smoothstep(-0.1, 0.02, h);
    if (starsOn > 0.01 && h > 0.0) {
      vec2 grid = vec2(atan(dir.z, dir.x), asin(clamp(h, -1.0, 1.0))) * 90.0;
      vec2 cell = floor(grid);
      float seed = hash(cell);
      vec2 spot = vec2(hash(cell + 3.1), hash(cell + 7.7)) * 0.6 + 0.2;
      float star = step(0.955, seed) * smoothstep(0.16, 0.0, length(fract(grid) - spot));
      sky += vec3(0.85, 0.9, 1.0) * star * starsOn * smoothstep(0.02, 0.2, h) * (0.5 + hash(cell + 1.3));
    }
    float moonDot = dot(dir, moonDir);
    sky = mix(sky, vec3(0.95, 0.94, 0.86), smoothstep(0.99972, 0.9998, moonDot) * moonOn);
    sky += vec3(0.5, 0.6, 0.9) * pow(max(moonDot, 0.0), 180.0) * 0.25 * moonOn;
    float above = smoothstep(-0.004, 0.006, h);
    sky = mix(sky, sunTint, clamp((pow(toward, 500.0) * 0.55 + pow(toward, 30.0) * 0.12) * sunOn * above, 0.0, 1.0));
    vec3 disc = max(min(sky, vec3(1.0)), mix(sunTint, vec3(1.0, 0.98, 0.9), 0.6));
    sky = mix(sky, disc, smoothstep(0.99955, 0.99968, toward) * sunOn * above);
  }
`;

/** Moves the sun and lighting with the player's local time of day. */
export function createDaylightScene({ scene, hole, sky, sun, canvas, flash }: {
  scene: THREE.Scene; hole: Hole; sky: THREE.Mesh; sun: THREE.DirectionalLight; canvas: HTMLCanvasElement; flash: () => number;
}) {
  const skyMat = sky.material as THREE.ShaderMaterial;
  const u = skyMat.uniforms;
  const zenith = u.zenith.value as THREE.Color, horizon = u.horizon.value as THREE.Color, below = u.ground.value as THREE.Color;
  const fog = scene.fog as THREE.Fog;
  const hemi = scene.children.find((c): c is THREE.HemisphereLight => c instanceof THREE.HemisphereLight);
  const base = { zenith: zenith.clone(), horizon: horizon.clone(), below: below.clone(), fog: fog.color.clone(), position: sun.position.clone(), far: sun.shadow.camera.far, bias: sun.shadow.normalBias };

  Object.assign(u, {
    dayOn: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunTint: { value: raw(0xfff4dc) }, glowTint: { value: raw(0xff8a4c) },
    cloudTint: { value: new THREE.Color(0.94, 0.96, 0.98) }, moonDir: { value: new THREE.Vector3(0, 1, 0) },
    sunOn: { value: 0 }, glowOn: { value: 0 }, starsOn: { value: 0 }, moonOn: { value: 0 },
  });
  skyMat.fragmentShader = SHADER_HEAD + skyMat.fragmentShader
    .replace("sky = mix(sky, vec3(0.94, 0.96, 0.98),", `${SHADER_BODY}\n        sky = mix(sky, dayOn > 0.5 ? cloudTint : vec3(0.94, 0.96, 0.98),`);
  skyMat.needsUpdate = true;

  const day: Look = { at: 22, zenith: base.zenith, horizon: base.horizon, glow: raw(0xffd9a0), glowAmt: 0, cloud: new THREE.Color(0.94, 0.96, 0.98), light: sun.color.clone(), sun: sun.intensity, sky: hemi?.color.clone() ?? new THREE.Color(0xe0efff), bounce: hemi?.groundColor.clone() ?? new THREE.Color(0x40552d), hemi: hemi?.intensity ?? 1.7, shade: 1 };
  const looks: Look[] = [
    look(-14, 0x0b1430, 0x26365e, 0x3a4a80, 0, 0x1c2848, 0x9fb4ff, 0.75, 0x8296d4, 0x222c40, 0.95, 0.22),
    look(-9, 0x15224a, 0x44507e, 0x8a5a86, 0.35, 0x3a3c66, 0x9fb4ff, 0.4, 0x8a96cc, 0x262c3c, 1.0, 0.32),
    look(-5, 0x263a70, 0x8a6a90, 0xf07a5a, 0.7, 0x9a6a8a, 0xff8a60, 0.15, 0xa8a0c8, 0x2e3038, 1.1, 0.5),
    look(-1, 0x3a5488, 0xd88a78, 0xff7a3a, 0.95, 0xff9a7a, 0xff7a38, 1.1, 0xe0a890, 0x3a3a30, 1.2, 0.7),
    look(3, 0x3c5c8c, 0xe8a080, 0xff9a48, 0.85, 0xffb48a, 0xff9a48, 1.8, 0xf4c0a0, 0x40442e, 1.3, 0.85),
    look(10, 0x34567e, 0xc8b8a8, 0xffc080, 0.4, 0xffe0c0, 0xffd6a0, 2.1, 0xf0e0d0, 0x404e2e, 1.6, 0.95),
    day,
  ];
  const dawn = raw(0xff8aa0);

  const place = localPlace();
  const animalReplay = canvas.hasAttribute("data-animal-replay");
  const forward = headingTo(teeOf(hole), basketOf(hole));
  const clock = () => Number(canvas.getAttribute("data-sky-time")) || Date.now();

  const now = { zenith: new THREE.Color(), horizon: new THREE.Color(), glow: new THREE.Color(), cloud: new THREE.Color(), light: new THREE.Color(), sky: new THREE.Color(), bounce: new THREE.Color(), glowAmt: 0, sun: 0, hemi: 0, shade: 1 };
  const sunDir = u.sunDir.value as THREE.Vector3, moonDir = u.moonDir.value as THREE.Vector3;
  const lightDir = new THREE.Vector3();
  const flashColor = new THREE.Color(0xdfe8ff);
  const extent = Math.max(60, sun.shadow.camera.right);
  const reach = extent + 120;
  let offset = 0, sampled = -Infinity, elevation = 0, scan = 0, shade = 1;
  const dimmed = new Map<THREE.Material, THREE.Color | number>();

  const toWorld = (azimuth: number, elev: number, out: THREE.Vector3) => {
    const heading = azimuth + offset;
    return out.set(Math.sin(heading) * Math.cos(elev), Math.sin(elev), -Math.cos(heading) * Math.cos(elev));
  };

  /** The clearest gap in the tree line seen from the tee. */
  function skyline() {
    const tee = teeOf(hole);
    const eye = { x: tee.x - Math.sin(forward) * 7, z: tee.z - Math.cos(forward) * 7 };
    const trees = hole.trees.map((t) => {
      const shape = treeShape(t.scale, t.pine, t), d = Math.max(1, Math.hypot(t.x - eye.x, t.z - eye.z));
      return { at: headingTo(eye, t), half: Math.atan(shape.canopyR / d) + 2.5 * RAD, top: Math.atan((shape.canopyY + shape.canopyH - 4) / d) };
    });
    let best = forward, score = Infinity;
    const span = canvas.clientWidth < canvas.clientHeight ? 14 : 24;
    for (let deg = -span; deg <= span; deg += 1) {
      const h = forward + deg * RAD;
      let top = 0;
      for (const t of trees) if (Math.abs(Math.atan2(Math.sin(t.at - h), Math.cos(t.at - h))) < t.half) top = Math.max(top, t.top);
      const s = top + Math.abs(deg) * RAD * 0.08;
      if (s < score) { score = s; best = h; }
    }
    return best;
  }
  const gap = skyline();

  function orient(time: number) {
    // Holes have no compass bearing, so face the nearest sunrise or sunset toward the view from the tee.
    const edge = nearestHorizon(time, place.lat, place.lon);
    offset = gap - (edge?.azimuth ?? Math.PI / 2);
  }

  function sample(time: number) {
    if (Math.abs(time - sampled) > 3600000) orient(time);
    sampled = time;
    const s = sunPosition(time, place.lat, place.lon);
    let elev = s.elevation;
    if (animalReplay && elev < 2 * RAD) elev = 2 * RAD;
    elevation = elev / RAD;
    toWorld(s.azimuth, elev, sunDir);
    toWorld(forward + 0.25 - offset, 13 * RAD, moonDir);
    let i = 0;
    while (i < looks.length - 2 && elevation > looks[i + 1].at) i++;
    const a = looks[i], b = looks[i + 1];
    const t = THREE.MathUtils.clamp((elevation - a.at) / (b.at - a.at), 0, 1);
    for (const k of ["zenith", "horizon", "glow", "cloud", "light", "sky", "bounce"] as const) now[k].copy(a[k]).lerp(b[k], t);
    for (const k of ["glowAmt", "sun", "hemi", "shade"] as const) now[k] = THREE.MathUtils.lerp(a[k], b[k], t);
    if (s.morning) {
      now.glow.lerp(dawn, 0.3 * now.glowAmt);
      now.cloud.lerp(dawn, 0.25 * now.glowAmt);
      now.horizon.lerp(dawn, 0.15 * now.glowAmt);
    }
    (u.sunTint.value as THREE.Color).copy(raw(0xff7a30)).lerp(raw(0xfff6e0), smooth(0, 14, elevation));
    (u.glowTint.value as THREE.Color).copy(now.glow);
    if (elevation > -5) lightDir.copy(sunDir).setY(0).normalize().multiplyScalar(Math.cos(Math.max(elev, 9 * RAD))).setY(Math.sin(Math.max(elev, 9 * RAD)));
    else lightDir.copy(moonDir).setY(0).normalize().multiplyScalar(Math.cos(40 * RAD)).setY(Math.sin(40 * RAD));
    canvas.toggleAttribute("data-night", elevation < -6);
  }

  const tint = (out: THREE.Color, hex: number, ref: THREE.Color, cur: THREE.Color) => {
    out.set(hex);
    const r = cur.r / ref.r, g = cur.g / ref.g, b = cur.b / ref.b, avg = Math.min(1, (r + g + b) / 3);
    const k = (v: number) => Math.max(0.3, avg + (v - avg) * 0.45);
    return out.setRGB(Math.min(1, out.r * k(r)), Math.min(1, out.g * k(g)), Math.min(1, out.b * k(b)));
  };

  function dim(on: boolean) {
    if (!on) {
      dimmed.forEach((v, m) => { if (typeof v === "number") (m as THREE.MeshStandardMaterial).envMapIntensity = v; else (m as THREE.MeshBasicMaterial).color.copy(v); });
      dimmed.clear();
      return;
    }
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || Array.isArray(m) || dimmed.has(m)) return;
      if (m instanceof THREE.MeshBasicMaterial && m.map && m.toneMapped) dimmed.set(m, m.color.clone());
      else if (m instanceof THREE.MeshStandardMaterial && m.envMap) dimmed.set(m, m.envMapIntensity);
    });
  }

  function applyShade() {
    dimmed.forEach((v, m) => {
      if (typeof v === "number") (m as THREE.MeshStandardMaterial).envMapIntensity = v * shade;
      else (m as THREE.MeshBasicMaterial).color.copy(v).multiplyScalar(shade);
    });
  }

  return {
    update(delta: number, high: boolean) {
      const time = clock();
      if (canvas.hasAttribute("data-sky-time") ? time !== sampled : Math.abs(time - sampled) > 2000) sample(time);
      const kind = weatherFor(hole.id)?.kind ?? "clear";
      const w = kind === "clear" ? null : WEATHER_LOOKS[kind];
      const f = flash();
      u.dayOn.value = 1;
      if (w) {
        tint(zenith, w.zenith, base.zenith, now.zenith).lerp(flashColor, f * 0.6);
        tint(horizon, w.horizon, base.horizon, now.horizon).lerp(flashColor, f * 0.5);
        below.copy(horizon);
        skyFog(horizon, fog.color);
      } else {
        zenith.copy(now.zenith);
        horizon.copy(now.horizon);
        const dayness = smooth(10, 22, elevation);
        below.copy(horizon).lerp(base.below, dayness);
        skyFog(horizon, fog.color).lerp(base.fog, dayness);
      }
      (u.cloudTint.value as THREE.Color).copy(now.cloud);
      if (w) (u.cloudTint.value as THREE.Color).lerp(horizon, 0.6 * (1 - smooth(10, 22, elevation)));
      const clear = kind === "clear" ? 1 : kind === "cloudy" ? 0.3 : 0;
      u.sunOn.value = clear * smooth(-2, 0.5, elevation);
      u.glowOn.value = now.glowAmt * (w ? 0.2 : 1);
      u.starsOn.value = kind === "clear" ? 1 - smooth(-12, -5, elevation) : 0;
      u.moonOn.value = kind === "clear" ? 1 - smooth(-10, -3, elevation) : 0;
      u.cloudsOn.value = THREE.MathUtils.lerp(0.25, 1, smooth(-12, -2, elevation));
      sun.position.copy(sun.target.position).addScaledVector(lightDir, reach);
      if (sun.shadow.camera.far !== reach + extent + 120) {
        sun.shadow.camera.far = reach + extent + 120;
        sun.shadow.camera.updateProjectionMatrix();
      }
      sun.shadow.normalBias = base.bias + 0.06 * (1 - smooth(5, 25, elevation));
      sun.color.copy(now.light);
      sun.intensity = now.sun * (w?.sun ?? 1) * (w ? 0.5 + 0.5 * smooth(5, 20, elevation) : 1);
      if (hemi) {
        hemi.color.copy(now.sky);
        hemi.groundColor.copy(now.bounce);
        hemi.intensity = Math.max(now.hemi * (w?.sky ?? 1), 0.85) + f * 1.8 + (high ? 0.5 * (1 - smooth(-10, 0, elevation)) : 0);
      }
      shade = now.shade;
      if (shade < 0.999) {
        if ((scan -= delta) <= 0) { scan = 2; dim(true); }
        applyShade();
      } else if (dimmed.size) dim(false);
    },
    bodies() {
      return { sun: sunDir, moon: moonDir, sunOn: Number(u.sunOn.value) > 0.15, moonOn: Number(u.moonOn.value) > 0.15 };
    },
    timeAt(dir: THREE.Vector3, moon: boolean) {
      const start = clock();
      const probe = new THREE.Vector3();
      let best = start, score = -2;
      for (let t = start - 43200000; t <= start + 43200000; t += 300000) {
        const s = sunPosition(t, place.lat, place.lon);
        if (moon) toWorld(s.azimuth + Math.PI, THREE.MathUtils.clamp(-s.elevation, 10 * RAD, 62 * RAD), probe);
        else toWorld(s.azimuth, s.elevation, probe);
        const d = probe.dot(dir);
        if (d > score) { score = d; best = t; }
      }
      return best;
    },
    release() {
      dim(false);
      scan = 0;
      sampled = -Infinity;
      canvas.removeAttribute("data-night");
      u.dayOn.value = 0;
      sun.position.copy(base.position);
      sun.shadow.camera.far = base.far;
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = base.bias;
    },
  };
}
