"use client";

import { useState } from "react";
import type { PlayerProfile } from "@/lib/types";
import { adminFetch } from "@/lib/adminFetch";

export default function AdminSocialsUpdate({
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

  async function updateSocials() {
    if (!pdgaNumber || busy) return;
    setBusy(true);
    setMessage("Queuing social search…");
    try {
      const startResponse = await adminFetch("/api/admin/socials-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminPdga, pdgaNumber }),
      });
      const startData = (await startResponse.json()) as { id?: string; error?: string; message?: string };
      if (!startResponse.ok || !startData.id) {
        throw new Error(startData.error ?? "Could not queue the social search.");
      }
      setMessage(startData.message || "Waiting for the social worker.");

      for (let attempt = 0; attempt < 300; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
        const pollResponse = await adminFetch(
          `/api/admin/socials-update?adminPdga=${encodeURIComponent(adminPdga)}&jobId=${encodeURIComponent(startData.id)}`,
        );
        const job = (await pollResponse.json()) as {
          status?: string;
          message?: string;
          error?: string;
          player?: PlayerProfile;
        };
        if (!pollResponse.ok) throw new Error(job.error ?? "Could not check the social search.");
        if (job.message) setMessage(job.message);
        if (job.status === "error") throw new Error(job.error ?? "Social search failed.");
        if (job.status === "done" && job.player) {
          onUpdated(job.player);
          setMessage("Social accounts updated.");
          return;
        }
      }
      throw new Error("The social search is taking longer than expected.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update social accounts.");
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
        onClick={() => void updateSocials()}
      >
        {busy ? "Updating socials…" : "Update socials"}
      </button>
      {message ? <p className="mt-2 text-sm text-muted">{message}</p> : null}
    </div>
  );
}
