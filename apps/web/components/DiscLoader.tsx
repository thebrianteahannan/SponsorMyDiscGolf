"use client";

import { useEffect, useRef, useState } from "react";

export default function DiscLoader({ message }: { message: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let dispose: (() => void) | undefined;
    let cancelled = false;

    void import("@smdg/engine")
      .then(({ mountHoleFlight }) => {
        if (cancelled) return;
        try {
          const handle = mountHoleFlight(canvas);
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
    <div className="disc-loader" role="status" aria-live="polite">
      <div className="disc-scene" aria-hidden="true">
        {failed ? <div className="disc-fallback" /> : <canvas ref={canvasRef} className="disc-canvas" />}
      </div>
      <p className="disc-loader-message">{message || "Looking up that PDGA number…"}</p>
    </div>
  );
}
