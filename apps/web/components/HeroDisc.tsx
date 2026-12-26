"use client";

import { useEffect, useRef, useState } from "react";
import type { ProductDiscHandle } from "@smdg/engine";
import SpinDyeStudio from "@/components/SpinDyeStudio";
import SpinDyePreview from "@/components/SpinDyePreview";
import { parseSpinDye, randomSpinDye, renderSpinDye, type SpinDye } from "@/lib/spinDye";

export default function HeroDisc() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<ProductDiscHandle | null>(null);
  const [failed, setFailed] = useState(false);
  const [design, setDesign] = useState<SpinDye | null>(null);
  const [open, setOpen] = useState(false);
  const [replay, setReplay] = useState(0);
  const animateRef = useRef(true);
  const currentRef = useRef<SpinDye | null>(null);

  useEffect(() => {
    void Promise.resolve().then(() => {
      let restored: SpinDye | null = null;
      try {
        const draft = window.sessionStorage.getItem("smdg-spin-dye-draft");
        if (draft) {
          restored = parseSpinDye(JSON.parse(draft));
          window.sessionStorage.removeItem("smdg-spin-dye-draft");
        }
      } catch {
        // Generate a new design when no valid draft is available.
      }
      setDesign((current) => current ?? restored ?? randomSpinDye());
      if (restored) setOpen(true);
    });
  }, []);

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
          handleRef.current = handle;
          dispose = handle.dispose;
          const current = currentRef.current;
          if (current) {
            handle.setDye({ ...current, canvas: renderSpinDye(current), animate: true });
          }
        } catch {
          setFailed(true);
        }
      })
      .catch(() => setFailed(true));

    return () => {
      cancelled = true;
      handleRef.current = null;
      dispose?.();
    };
  }, []);

  useEffect(() => {
    currentRef.current = design;
    if (!design || !handleRef.current) return;
    handleRef.current.setDye({ ...design, canvas: renderSpinDye(design), animate: animateRef.current });
    animateRef.current = false;
  }, [design, replay]);

  function change(next: SpinDye, animate = false) {
    animateRef.current = animate;
    setDesign(next);
  }

  return (
    <div className="hero-disc">
      <div aria-hidden="true" className="w-full">
        <div className={failed ? "hidden" : "hero-disc"}>
          <canvas ref={canvasRef} className="hero-disc-canvas" />
        </div>
        {failed ? (
          <div className="mx-auto my-6 w-52">
            {design ? <SpinDyePreview design={design} /> : <div className="disc-fallback hero-disc-fallback" />}
          </div>
        ) : null}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <button
          type="button"
          disabled={!design}
          onClick={() => change(randomSpinDye(), true)}
          className="rounded-full border border-line bg-desk/80 px-4 py-2 text-sm font-semibold text-ink hover:border-neon disabled:opacity-50"
        >
          Random dye
        </button>
        <button
          type="button"
          disabled={!design}
          onClick={() => setOpen(true)}
          className="rounded-full border border-neon bg-desk/80 px-4 py-2 text-sm font-semibold text-neon hover:bg-desk disabled:opacity-50"
        >
          Customize spin dye
        </button>
      </div>
      {open && design ? (
        <SpinDyeStudio
          design={design}
          onChange={change}
          onReplay={() => {
            animateRef.current = true;
            setReplay((value) => value + 1);
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}
