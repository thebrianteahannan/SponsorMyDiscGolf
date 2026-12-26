"use client";

import { useState } from "react";
import type { PlayerProfile } from "@/lib/types";
import { adminFetch } from "@/lib/adminFetch";

export default function AdminPdgaUpdate({
  pdgaNumber,
  adminPdga,
  onUpdated,
}: {
  pdgaNumber: string;
  adminPdga: string;
  onUpdated: (player: PlayerProfile) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function updatePdga() {
    if (!pdgaNumber || busy) return;
    setBusy(true);
    setMessage("Queuing PDGA update…");
    try {
      const startResponse = await adminFetch("/api/admin/pdga-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminPdga, pdgaNumber }),
      });
      const startData = (await startResponse.json()) as { id?: string; error?: string; message?: string };
      if (!startResponse.ok || !startData.id) {
        throw new Error(startData.error ?? "Could not queue the PDGA update.");
      }
      setMessage(startData.message || "Waiting for the scraper.");

      for (let attempt = 0; attempt < 180; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
        const pollResponse = await adminFetch(
          `/api/admin/pdga-update?adminPdga=${encodeURIComponent(adminPdga)}&jobId=${encodeURIComponent(startData.id)}`,
        );
        const job = (await pollResponse.json()) as {
          status?: string;
          message?: string;
          error?: string;
          player?: PlayerProfile;
        };
        if (!pollResponse.ok) throw new Error(job.error ?? "Could not check the PDGA update.");
        if (job.message) setMessage(job.message);
        if (job.status === "error") throw new Error(job.error ?? "PDGA update failed.");
        if (job.status === "done" && job.player) {
          onUpdated(job.player);
          setMessage("PDGA information updated.");
          return;
        }
      }
      throw new Error("The PDGA update is taking longer than expected.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update PDGA information.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest disabled:opacity-40"
        disabled={busy || !pdgaNumber}
        onClick={() => void updatePdga()}
      >
        {busy ? "Updating PDGA…" : "Update PDGA info"}
      </button>
      {message ? <p className="mt-2 text-sm text-muted">{message}</p> : null}
    </div>
  );
}
