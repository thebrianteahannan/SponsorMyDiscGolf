"use client";

import { useEffect, useRef, useState } from "react";

export default function HeroDisc() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let dispose: (() => void) | undefined;
    let cancelled = false;

    void import("@smdg/engine")
      .then(({ mountProductDisc }) => {
        if (cancelled) return;
        try {
          const handle = mountProductDisc(canvas);
          if (!handle) {
            setFailed(true);
            return;
          }
          dispose = handle.dispose;
        } catch {
          setFailed(true);
        }
      })
      .catch(() => setFailed(true));

    return () => {
      cancelled = true;
      dispose?.();
    };
  }, []);

  return (
    <div className="hero-disc" aria-hidden="true">
      {failed ? <div className="disc-fallback hero-disc-fallback" /> : <canvas ref={canvasRef} className="hero-disc-canvas" />}
    </div>
  );
}
