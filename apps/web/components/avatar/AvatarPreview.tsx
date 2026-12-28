"use client";

import { useEffect, useRef, useState } from "react";
import type { Avatar } from "@/lib/game/avatar";

type Preview = {
  setAvatar: (avatar: Avatar) => void;
  rotate: (delta: number) => void;
  dispose: () => void;
};

export default function AvatarPreview({ avatar, className = "h-80" }: { avatar: Avatar; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<Preview | null>(null);
  const avatarRef = useRef(avatar);
  const dragRef = useRef<number | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let preview: Preview | null = null;
    void Promise.all([import("three"), import("./avatarModel")]).then(([THREE, { createAvatarModel }]) => {
      const canvas = canvasRef.current;
      if (cancelled || !canvas) return;
      try {
        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        const scene = new THREE.Scene();
        scene.add(new THREE.HemisphereLight(0xffffff, 0x526044, 2.2));
        const light = new THREE.DirectionalLight(0xffffff, 2);
        light.position.set(2, 4, -4);
        scene.add(light);
        const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20);
        camera.position.set(0, 1.4, -4.5);
        camera.lookAt(0, 1.15, 0);

        const turntable = new THREE.Group();
        scene.add(turntable);
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 0.7, 0.06, 48),
          new THREE.MeshStandardMaterial({ color: 0x315b3c, roughness: 0.9 }),
        );
        base.position.y = -0.03;
        turntable.add(base);
        let model = createAvatarModel(avatarRef.current, false);
        turntable.add(model.group);

        const resize = () => {
          const w = Math.max(1, canvas.clientWidth);
          const h = Math.max(1, canvas.clientHeight);
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        resize();

        let frame = 0;
        const render = () => {
          renderer.render(scene, camera);
          frame = requestAnimationFrame(render);
        };
        render();

        preview = {
          setAvatar(next) {
            turntable.remove(model.group);
            model.dispose();
            model = createAvatarModel(next, false);
            turntable.add(model.group);
          },
          rotate(delta) {
            turntable.rotation.y += delta;
          },
          dispose() {
            cancelAnimationFrame(frame);
            observer.disconnect();
            model.dispose();
            base.geometry.dispose();
            base.material.dispose();
            renderer.dispose();
          },
        };
        previewRef.current = preview;
        setFailed(false);
      } catch {
        setFailed(true);
      }
    }).catch(() => {
      if (!cancelled) setFailed(true);
    });

    return () => {
      cancelled = true;
      preview?.dispose();
      previewRef.current = null;
    };
  }, []);

  useEffect(() => {
    avatarRef.current = avatar;
    previewRef.current?.setAvatar(avatar);
  }, [avatar]);

  return (
    <div className={`relative overflow-hidden rounded-xl bg-gradient-to-b from-[#263d50] to-[#14251f] ${className}`}>
      <canvas
        ref={canvasRef}
        aria-label="3D avatar preview"
        className="block h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
        onPointerDown={(e) => {
          dragRef.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (dragRef.current === null) return;
          previewRef.current?.rotate((e.clientX - dragRef.current) * 0.012);
          dragRef.current = e.clientX;
        }}
        onPointerUp={() => { dragRef.current = null; }}
        onPointerCancel={() => { dragRef.current = null; }}
      />
      {failed ? (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-muted">3D preview is unavailable in this browser.</p>
      ) : (
        <div className="absolute inset-x-2 bottom-2 flex items-center justify-center gap-2">
          <button type="button" aria-label="Rotate avatar left" onClick={() => previewRef.current?.rotate(-Math.PI / 4)} className="rounded-full bg-desk/80 px-3 py-1 text-sm text-ink">←</button>
          <span className="pointer-events-none rounded-full bg-desk/80 px-2 py-1 text-xs text-ink">Drag to rotate</span>
          <button type="button" aria-label="Rotate avatar right" onClick={() => previewRef.current?.rotate(Math.PI / 4)} className="rounded-full bg-desk/80 px-3 py-1 text-sm text-ink">→</button>
        </div>
      )}
    </div>
  );
}
