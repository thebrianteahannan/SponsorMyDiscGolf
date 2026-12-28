import * as THREE from "three";
import type { Hole } from "@/lib/game/holes";
import type { Wind } from "@/lib/game/physics";
import { courseOfHole, loadWeather, setWeather, type Weather, type WeatherKind } from "@/lib/game/weather";
import { createWeatherSound } from "./weatherSound";

export const WEATHER_LOOKS: Record<Exclude<WeatherKind, "clear">, { zenith: number; horizon: number; sun: number; sky: number; near: number; far: number }> = {
  cloudy: { zenith: 0x8a96a3, horizon: 0xc3cad1, sun: 0.45, sky: 0.9, near: 140, far: 560 },
  fog: { zenith: 0xb4bcc3, horizon: 0xc9cfd4, sun: 0.35, sky: 0.9, near: 15, far: 170 },
  rain: { zenith: 0x5d6875, horizon: 0x8f9aa5, sun: 0.3, sky: 0.8, near: 50, far: 320 },
  storm: { zenith: 0x353d49, horizon: 0x66707c, sun: 0.18, sky: 0.7, near: 40, far: 260 },
  snow: { zenith: 0xa9b4c0, horizon: 0xdde3e9, sun: 0.4, sky: 1, near: 40, far: 280 },
};

const BOX = 36;
// The sky shader writes its colors straight to the screen, so fog has to be matched to that.
const skyFog = (c: THREE.Color) => new THREE.Color().setRGB(c.r, c.g, c.b, THREE.SRGBColorSpace);

export function createSceneWeather({ scene, hole, sky, sun, ground, canvas, low }: {
  scene: THREE.Scene;
  hole: Hole;
  sky: THREE.Mesh;
  sun: THREE.DirectionalLight;
  ground: THREE.MeshStandardMaterial[];
  canvas: HTMLCanvasElement;
  low: boolean;
}) {
  const replayStorm = canvas.hasAttribute("data-lightning-replay");
  const course = replayStorm || canvas.hasAttribute("data-animal-replay") ? null : courseOfHole(hole.id);
  const uniforms = (sky.material as THREE.ShaderMaterial).uniforms;
  const fog = scene.fog as THREE.Fog;
  const hemi = scene.children.find((c): c is THREE.HemisphereLight => c instanceof THREE.HemisphereLight);
  const base = {
    zenith: (uniforms.zenith.value as THREE.Color).clone(),
    horizon: (uniforms.horizon.value as THREE.Color).clone(),
    below: (uniforms.ground.value as THREE.Color).clone(),
    fog: fog.color.clone(),
    near: fog.near, far: fog.far,
    sun: sun.intensity, hemi: hemi?.intensity ?? 1.7,
    ground: ground.map((m) => ({ color: m.color.clone(), roughness: m.roughness })),
  };
  const sound = createWeatherSound();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const snowCover = ground.map(() => ({ value: 0 }));
  ground.forEach((m, i) => {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.snowCover = snowCover[i];
      shader.fragmentShader = "uniform float snowCover;\n" + shader.fragmentShader.replace(
        "#include <map_fragment>",
        "#include <map_fragment>\n float snowGrain = dot(diffuseColor.rgb, vec3(0.333));\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.82, 0.88) * (0.85 + snowGrain * 0.6), snowCover);",
      );
    };
  });

  let weather: Weather | null = null;
  let disposed = false;
  let visible = true;
  let particles: THREE.Points | THREE.LineSegments | null = null;
  let drops = new Float32Array(0);
  let count = 0;
  let nextStrike = 4;
  let flash = -1, flashLevel = 0;
  const boltGeometry = new THREE.BufferGeometry();
  boltGeometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3 * 240), 3));
  const bolt = new THREE.LineSegments(boltGeometry, new THREE.LineBasicMaterial({ color: 0xf2f6ff, fog: false, transparent: true }));
  bolt.frustumCulled = false;
  bolt.visible = false;
  scene.add(bolt);
  const flashColor = new THREE.Color(0xdfe8ff);
  const look = { zenith: new THREE.Color(), horizon: new THREE.Color() };
  const forward = new THREE.Vector3();

  function clearParticles() {
    if (!particles) return;
    scene.remove(particles);
    particles.geometry.dispose();
    const m = particles.material as THREE.PointsMaterial;
    m.map?.dispose();
    m.dispose();
    particles = null;
  }

  function makeParticles(w: Weather) {
    clearParticles();
    if (w.kind !== "rain" && w.kind !== "storm" && w.kind !== "snow") return;
    const snow = w.kind === "snow";
    count = Math.round((low ? 1200 : 3600) * w.intensity);
    drops = new Float32Array(count * 3);
    for (let i = 0; i < drops.length; i++) drops[i] = Math.random() * BOX;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * (snow ? 3 : 6)), 3));
    if (snow) {
      const c = document.createElement("canvas");
      c.width = c.height = 32;
      const g = c.getContext("2d")!;
      const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 32, 32);
      particles = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    } else {
      particles = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xc9d6e2, transparent: true, opacity: 0.45, depthWrite: false }));
    }
    particles.frustumCulled = false;
    scene.add(particles);
  }

  function apply(w: Weather | null) {
    weather = w;
    flash = -1;
    flashLevel = 0;
    bolt.visible = false;
    setWeather(hole.id, w);
    const kind = w?.kind ?? "clear";
    const l = kind === "clear" ? null : WEATHER_LOOKS[kind];
    look.zenith.copy(l ? new THREE.Color(l.zenith) : base.zenith);
    look.horizon.copy(l ? new THREE.Color(l.horizon) : base.horizon);
    (uniforms.zenith.value as THREE.Color).copy(look.zenith);
    (uniforms.horizon.value as THREE.Color).copy(look.horizon);
    (uniforms.ground.value as THREE.Color).copy(l ? look.horizon : base.below);
    fog.color.copy(l ? skyFog(look.horizon) : base.fog);
    fog.near = l?.near ?? base.near;
    fog.far = l?.far ?? base.far;
    sun.intensity = base.sun * (l?.sun ?? 1);
    if (hemi) hemi.intensity = base.hemi * (l?.sky ?? 1);
    const wet = kind === "rain" || kind === "storm";
    ground.forEach((m, i) => {
      m.color.copy(base.ground[i].color);
      if (wet) m.color.multiplyScalar(0.75);
      m.roughness = wet ? 0.55 : base.ground[i].roughness;
    });
    // Keep the fairway a little visible under the snow.
    snowCover.forEach((u, i) => { u.value = kind === "snow" ? (i ? 0.7 : 0.88) : 0; });
    sound.setRain(wet && visible ? w!.intensity : 0);
    if (w) makeParticles(w);
    else clearParticles();
  }

  async function refresh() {
    if (!course) return;
    const w = await loadWeather(course);
    if (disposed || !w) return;
    if (weather && weather.kind === w.kind && weather.intensity === w.intensity && weather.temperature === w.temperature) return;
    apply(w);
  }
  if (replayStorm) apply({ kind: "storm", label: "Storm", temperature: 18, intensity: 0.7 });
  void refresh();
  const timer = course ? window.setInterval(() => void refresh(), 15 * 60 * 1000) : 0;

  function strike(camera: THREE.Camera) {
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const angle = Math.atan2(forward.x, forward.z) + (Math.random() - 0.5) * 0.8;
    const dist = 160 + Math.random() * 80;
    let x = camera.position.x + Math.sin(angle) * dist;
    let z = camera.position.z + Math.cos(angle) * dist;
    let y = camera.position.y + 110;
    const p = boltGeometry.attributes.position as THREE.BufferAttribute;
    let i = 0;
    const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
      // Several offset strokes make the bolt read thicker than a single line.
      for (const o of [-0.45, -0.15, 0.15, 0.45]) {
        if (i + 1 >= p.count) return;
        p.setXYZ(i++, ax + o, ay, az + o);
        p.setXYZ(i++, bx + o, by, bz + o);
      }
    };
    while (y > camera.position.y - 5 && i < 220) {
      const nx = x + (Math.random() - 0.5) * 14, ny = y - 9 - Math.random() * 6, nz = z + (Math.random() - 0.5) * 14;
      seg(x, y, z, nx, ny, nz);
      if (Math.random() < 0.3) seg(nx, ny, nz, nx + (Math.random() - 0.5) * 30, ny - 18, nz + (Math.random() - 0.5) * 30);
      x = nx; y = ny; z = nz;
    }
    boltGeometry.setDrawRange(0, i);
    p.needsUpdate = true;
    flash = 0;
    sound.thunder(0.6 + Math.random() * 1.6);
  }

  return {
    reapply: () => apply(weather),
    flash: () => flashLevel,
    update(delta: number, time: number, camera: THREE.Camera, wind: Wind) {
      if (!weather) return;
      const shown = canvas.clientWidth > 0;
      if (shown !== visible) {
        visible = shown;
        sound.setRain(shown && (weather.kind === "rain" || weather.kind === "storm") ? weather.intensity : 0);
      }
      if (!shown) return;
      const kind = weather.kind;
      if (particles) {
        const snow = kind === "snow";
        (particles.material as THREE.PointsMaterial).color.set(canvas.hasAttribute("data-night") ? 0x56627a : snow ? 0xffffff : 0xc9d6e2);
        const fall = snow ? 1.3 : 16;
        const wx = wind.x * (snow ? 0.5 : 0.6), wz = -wind.z * (snow ? 0.5 : 0.6);
        const pos = particles.geometry.attributes.position as THREE.BufferAttribute;
        const arr = pos.array as Float32Array;
        const c = camera.position;
        const wrap = (v: number, center: number) => center + ((((v - center) % BOX) + BOX * 1.5) % BOX) - BOX / 2;
        for (let i = 0; i < count; i++) {
          const k = i * 3;
          drops[k] += (wx + (snow ? Math.sin(time + i) * 0.4 : 0)) * delta;
          drops[k + 1] -= fall * delta;
          drops[k + 2] += wz * delta;
          const x = wrap(drops[k], c.x), y = wrap(drops[k + 1], c.y + 6), z = wrap(drops[k + 2], c.z);
          if (snow) {
            arr[k] = x; arr[k + 1] = y; arr[k + 2] = z;
          } else {
            const j = i * 6;
            arr[j] = x; arr[j + 1] = y; arr[j + 2] = z;
            arr[j + 3] = x - wx * 0.035; arr[j + 4] = y + fall * 0.035; arr[j + 5] = z - wz * 0.035;
          }
        }
        pos.needsUpdate = true;
      }
      if (kind !== "storm") return;
      nextStrike -= delta;
      if (nextStrike <= 0) {
        nextStrike = 6 + Math.random() * 10;
        if (calm) sound.thunder(1);
        else strike(camera);
      }
      if (flash >= 0) {
        flash += delta;
        const a = flash < 0.08 ? 1 : flash < 0.14 ? 0.2 : flash < 0.24 ? 0.8 : Math.max(0, 0.8 - (flash - 0.24) * 2.5);
        flashLevel = a;
        bolt.visible = flash < 0.3;
        (uniforms.zenith.value as THREE.Color).copy(look.zenith).lerp(flashColor, a * 0.6);
        (uniforms.horizon.value as THREE.Color).copy(look.horizon).lerp(flashColor, a * 0.5);
        fog.color.copy(skyFog(uniforms.horizon.value as THREE.Color));
        if (hemi) hemi.intensity = base.hemi * WEATHER_LOOKS.storm.sky + a * 1.8;
        if (flash > 0.6) {
          flash = -1;
          flashLevel = 0;
          bolt.visible = false;
          (uniforms.zenith.value as THREE.Color).copy(look.zenith);
          (uniforms.horizon.value as THREE.Color).copy(look.horizon);
          fog.color.copy(skyFog(look.horizon));
          if (hemi) hemi.intensity = base.hemi * WEATHER_LOOKS.storm.sky;
        }
      }
    },
    dispose() {
      disposed = true;
      window.clearInterval(timer);
      sound.dispose();
      clearParticles();
      scene.remove(bolt);
      boltGeometry.dispose();
      bolt.material.dispose();
      if (weather) setWeather(hole.id, null);
    },
  };
}
