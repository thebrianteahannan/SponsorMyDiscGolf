"use client";

import { useEffect, useRef, useState } from "react";
import { normalizeSponsorshipInterests } from "@/lib/blankProfile";
import { normalizePaymentMethods } from "@/lib/payments";
import { saveUserProfile } from "@/lib/storage";
import type { PlayerProfile } from "@/lib/types";

type Status = { state: "idle" | "saving" | "saved" | "error"; message: string };

type Controller = {
  latest: PlayerProfile;
  saved: string;
  savedPdga: string;
  ready: boolean;
  timer: number;
  running: boolean;
  failed: boolean;
  flush: (force?: boolean) => Promise<void>;
};

const digits = (value: string) => value.replace(/\D/g, "");

export function useProfileAutosave(
  profile: PlayerProfile,
  existing: PlayerProfile | undefined,
  pdgaReady: boolean,
) {
  const [status, setStatus] = useState<Status>({ state: "idle", message: "" });
  const ref = useRef<Controller | null>(null);
  const enabled = Boolean(existing);
  const existingId = existing?.id ?? "";
  const existingSlug = existing?.slug ?? "";

  useEffect(() => {
    if (!enabled) return;
    if (!ref.current) {
      const controller: Controller = {
        latest: profile,
        saved: JSON.stringify(profile),
        savedPdga: digits(profile.pdgaNumber),
        ready: pdgaReady,
        timer: 0,
        running: false,
        failed: false,
        flush: async () => {},
      };

      controller.flush = async (force = false) => {
        window.clearTimeout(controller.timer);
        controller.timer = 0;
        if (controller.running) return;
        controller.running = true;
        try {
          while (true) {
            const current = controller.latest;
            const snapshot = JSON.stringify(current);
            if (snapshot === controller.saved) {
              controller.failed = false;
              setStatus((previous) =>
                previous.state === "idle" || previous.state === "saved"
                  ? previous
                  : { state: "saved", message: "All changes saved." },
              );
              return;
            }

            let validation = "";
            if (!current.name.trim() || !current.hometown.trim()) {
              validation = "Name and hometown are required.";
            } else if (!current.contactEmail.trim() || !current.contactEmail.includes("@")) {
              validation = "Enter a required contact email.";
            } else if (
              current.contactEmail.trim().toLowerCase() !==
                (JSON.parse(controller.saved) as PlayerProfile).contactEmail.trim().toLowerCase() &&
              !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(current.contactEmail.trim())
            ) {
              validation = "Enter a valid contact email.";
            } else if (
              digits(current.pdgaNumber) !== controller.savedPdga &&
              (!controller.ready || !digits(current.pdgaNumber))
            ) {
              validation = "Changes will save after the PDGA number is loaded.";
            }
            if (validation) {
              setStatus({ state: "error", message: `Not saved. ${validation}` });
              return;
            }

            setStatus({ state: "saving", message: "Saving…" });
            try {
              await saveUserProfile({
                ...current,
                id: existingId,
                slug: existingSlug || current.slug,
                name: current.name.trim(),
                hometown: current.hometown.trim(),
                contactEmail: current.contactEmail.trim().toLowerCase(),
                upcomingTournaments: current.upcomingTournaments.filter(
                  (item) => item.name.trim() && item.date && item.location.trim(),
                ),
                pastTournaments: (current.pastTournaments ?? []).filter((item) => item.name.trim() && item.date),
                sponsorshipInterests: normalizeSponsorshipInterests(current.sponsorshipInterests, current.division),
                sponsorshipOther: "",
                paymentMethods: normalizePaymentMethods(current.paymentMethods),
                isUserProfile: true,
              });
              controller.saved = snapshot;
              controller.savedPdga = digits(current.pdgaNumber);
              controller.failed = false;
            } catch (error) {
              controller.failed = true;
              setStatus({
                state: "error",
                message: error instanceof Error ? error.message : "Could not save your profile.",
              });
              return;
            }

            // Let newer edits finish their debounce period before saving again.
            if (!force && controller.timer && JSON.stringify(controller.latest) !== controller.saved) return;
          }
        } finally {
          controller.running = false;
        }
      };

      ref.current = controller;
      return;
    }

    const controller = ref.current;
    const changed = JSON.stringify(controller.latest) !== JSON.stringify(profile);
    const becameReady = pdgaReady && !controller.ready;
    controller.latest = profile;
    controller.ready = pdgaReady;
    if (!changed && !becameReady) return;

    window.clearTimeout(controller.timer);
    controller.timer = 0;
    if (JSON.stringify(profile) === controller.saved && !controller.running) {
      controller.failed = false;
      setStatus((previous) =>
        previous.state === "idle" ? previous : { state: "saved", message: "All changes saved." },
      );
      return;
    }

    setStatus({ state: "saving", message: "Saving…" });
    const pdgaChanged = digits(profile.pdgaNumber) !== controller.savedPdga;
    controller.timer = window.setTimeout(() => {
      controller.timer = 0;
      void controller.flush();
    }, pdgaChanged ? 2500 : 800);
  }, [profile, enabled, pdgaReady, existingId, existingSlug]);

  useEffect(() => {
    if (!enabled) return;
    const warn = (event: BeforeUnloadEvent) => {
      const controller = ref.current;
      if (controller && (controller.running || JSON.stringify(controller.latest) !== controller.saved)) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      const controller = ref.current;
      if (controller && (controller.timer || JSON.stringify(controller.latest) !== controller.saved)) {
        if (!controller.failed) void controller.flush(true);
      }
    };
  }, [enabled]);

  useEffect(() => {
    if (status.state !== "saved") return;
    const timer = window.setTimeout(() => setStatus({ state: "idle", message: "" }), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  return {
    status,
    flush: () => ref.current?.flush(true),
  };
}

export function ProfileSaveStatus({
  status,
  retry,
}: {
  status: Status;
  retry: () => void;
}) {
  if (status.state === "idle") return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 right-4 z-30 max-w-[calc(100%-2rem)] rounded-xl border border-line bg-card px-4 py-3 text-sm shadow-lg ${
        status.state === "error" ? "text-[#ff8f8f]" : "text-ink"
      }`}
    >
      {status.message}
      {status.state === "error" ? (
        <button type="button" onClick={retry} className="ml-3 font-semibold text-forest underline">
          Retry
        </button>
      ) : null}
    </div>
  );
}
