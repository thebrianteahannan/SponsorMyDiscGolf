"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import SpinDyePreview from "@/components/SpinDyePreview";
import { securityRequest } from "@/lib/securityClient";
import type { SavedSpinDye } from "@/lib/spinDye";

export default function SpinDyeCollection() {
  const [discs, setDiscs] = useState<SavedSpinDye[] | null>(null);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState("");

  useEffect(() => {
    let active = true;
    void securityRequest<{ discs: SavedSpinDye[] }>("/api/spin-dyes")
      .then((data) => {
        if (active) setDiscs(data.discs);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load your disc collection.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (discs && window.location.hash === "#spin-dye-collection") {
      document.getElementById("spin-dye-collection")?.scrollIntoView();
    }
  }, [discs]);

  async function remove(disc: SavedSpinDye) {
    if (!window.confirm(`Remove "${disc.name}" from your collection?`)) return;
    setRemoving(disc.id);
    setError("");
    try {
      const data = await securityRequest<{ discs: SavedSpinDye[] }>("/api/spin-dyes", { action: "delete", id: disc.id });
      setDiscs(data.discs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove this disc.");
    } finally {
      setRemoving("");
    }
  }

  return (
    <section id="spin-dye-collection" className="mx-auto mt-6 max-w-3xl scroll-mt-24 px-4 sm:px-6">
      <div className="space-y-4 rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl text-forest-dark">My spin dye collection</h2>
          <Link href="/" className="text-sm font-semibold text-forest underline">Create a spin dye</Link>
        </div>
        {error ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}
        {!discs && !error ? <p className="text-sm text-muted">Loading your collection…</p> : null}
        {discs?.length === 0 ? <p className="text-sm text-muted">Save a spin dyed disc from the home page to start your collection.</p> : null}
        {discs?.length ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {discs.map((disc) => (
              <article key={disc.id} className="rounded-xl border border-line bg-inset p-3 text-center">
                <SpinDyePreview design={disc.design} />
                <h3 className="mt-3 break-words text-sm font-semibold text-ink">{disc.name}</h3>
                <p className="mt-1 text-xs capitalize text-muted">{disc.design.pattern} · {new Date(disc.createdAt).toLocaleDateString()}</p>
                <button
                  type="button"
                  disabled={Boolean(removing)}
                  onClick={() => void remove(disc)}
                  aria-label={`Remove ${disc.name}`}
                  className="mt-2 text-xs text-muted underline hover:text-ink disabled:opacity-50"
                >
                  {removing === disc.id ? "Removing…" : "Remove"}
                </button>
              </article>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
