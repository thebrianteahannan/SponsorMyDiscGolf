"use client";

import LocationRegion from "@/components/LocationRegion";

import { useEffect, useState } from "react";
import FormField from "@/components/FormField";
import { isAdminPdga } from "@/lib/admin";
import { getCurrentUser } from "@/lib/storage";
import { adminFetch } from "@/lib/adminFetch";

type PlayerMatch = {
  name: string;
  pdgaNumber: string;
  hometown: string;
};

export default function PdgaNumberField({
  value,
  pdgaLoaded,
  onChange,
  onBlur,
  onPick,
  locked = false,
}: {
  value: string;
  pdgaLoaded: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
  onPick?: (pdgaNumber: string) => void;
  locked?: boolean;
}) {
  const pdgaNumber = value.replace(/\D/g, "");
  const nameQuery = /[a-z]/i.test(value) ? value.trim() : "";
  const [preview, setPreview] = useState("");
  const [matches, setMatches] = useState<PlayerMatch[]>([]);
  const [adminPdga, setAdminPdga] = useState("");
  const adminSearch = isAdminPdga(adminPdga) && nameQuery.length >= 2;

  useEffect(() => {
    setAdminPdga(getCurrentUser()?.profile.pdgaNumber ?? "");
  }, []);

  useEffect(() => {
    if (pdgaNumber.length < 3 || nameQuery) {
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
  }, [pdgaNumber, nameQuery]);

  useEffect(() => {
    if (!adminSearch) {
      setMatches([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void adminFetch(
        `/api/admin/player-search?q=${encodeURIComponent(nameQuery)}&adminPdga=${encodeURIComponent(adminPdga)}`,
        { signal: controller.signal },
      )
        .then(async (response) => {
          const data = (await response.json()) as { players?: PlayerMatch[] };
          if (!controller.signal.aborted) setMatches(data.players ?? []);
        })
        .catch(() => {
          if (!controller.signal.aborted) setMatches([]);
        });
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [adminSearch, nameQuery, adminPdga]);

  return (
    <>
      <FormField
        label="PDGA number"
        readOnly={locked}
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
      {matches.length ? (
        <ul className="overflow-hidden rounded-xl border border-line bg-card">
          {matches.map((player) => (
            <li key={player.pdgaNumber}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-inset"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onChange(player.pdgaNumber);
                  setMatches([]);
                  onPick?.(player.pdgaNumber);
                }}
              >
                <span>{player.name}</span>
                <span className="text-muted">
                  <LocationRegion location={player.hometown} /> · #{player.pdgaNumber}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {isAdminPdga(adminPdga) && !pdgaNumber ? (
        <p className="text-sm text-muted">Type a player name to search the backlog.</p>
      ) : null}
      {preview ? <p className="text-sm text-muted">{preview}</p> : null}
    </>
  );
}
