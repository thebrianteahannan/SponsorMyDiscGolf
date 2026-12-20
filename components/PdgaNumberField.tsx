"use client";

import { useEffect, useState } from "react";
import FormField from "@/components/FormField";

export default function PdgaNumberField({
  value,
  pdgaLoaded,
  onChange,
  onBlur,
}: {
  value: string;
  pdgaLoaded: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  const pdgaNumber = value.replace(/\D/g, "");
  const [preview, setPreview] = useState("");

  useEffect(() => {
    if (pdgaNumber.length < 3) {
      setPreview("");
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setPreview(`Checking PDGA #${pdgaNumber}…`);
      void fetch("/api/pdga-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pdgaNumber }),
        signal: controller.signal,
      })
        .then(async (response) => {
          const data = (await response.json()) as { found?: boolean; name?: string };
          if (controller.signal.aborted) return;
          setPreview(
            data.found && data.name
              ? `${data.name} · PDGA #${pdgaNumber}`
              : `No player found for PDGA #${pdgaNumber}. Keep typing if the number is longer.`,
          );
        })
        .catch(() => {
          if (!controller.signal.aborted) setPreview("");
        });
    }, 1100);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [pdgaNumber]);

  return (
    <>
      <FormField
        label="PDGA number"
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        trailing={
          pdgaLoaded && pdgaNumber ? (
            <button
              type="button"
              className="rounded-full border border-line bg-card px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted hover:text-forest"
              onClick={(event) => {
                event.preventDefault();
                window.open(`https://www.pdga.com/player/${pdgaNumber}`, "_blank", "noopener,noreferrer");
              }}
            >
              Go to PDGA page
            </button>
          ) : null
        }
      />
      {preview ? <p className="text-sm text-muted">{preview}</p> : null}
    </>
  );
}
