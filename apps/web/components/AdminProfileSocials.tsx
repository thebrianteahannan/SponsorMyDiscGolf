"use client";

import { useState } from "react";
import SocialField from "@/components/SocialField";
import { EMPTY_SOCIALS, type PlayerProfile, type SocialFollowers, type SocialLinks } from "@/lib/types";
import { adminFetch } from "@/lib/adminFetch";

const NETWORKS = Object.keys(EMPTY_SOCIALS) as Array<keyof SocialLinks>;

export default function AdminProfileSocials({
  player,
  adminPdga,
  onSaved,
}: {
  player: PlayerProfile;
  adminPdga: string;
  onSaved: (socials: SocialLinks, socialFollowers: SocialFollowers) => void;
}) {
  const [socials, setSocials] = useState<SocialLinks>({ ...EMPTY_SOCIALS, ...player.socials });
  const [followers, setFollowers] = useState<SocialFollowers>({
    instagram: player.socialFollowers?.instagram ?? 0,
    youtube: player.socialFollowers?.youtube ?? 0,
    tiktok: player.socialFollowers?.tiktok ?? 0,
    facebook: player.socialFollowers?.facebook ?? 0,
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function save(nextSocials: SocialLinks) {
    setSaving(true);
    setMessage("");
    try {
      const response = await adminFetch("/api/admin/socials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminPdga, pdgaNumber: player.pdgaNumber, socials: nextSocials }),
      });
      const data = (await response.json()) as {
        error?: string;
        socials?: SocialLinks;
        socialFollowers?: SocialFollowers;
      };
      if (!response.ok || !data.socials || !data.socialFollowers) {
        throw new Error(data.error ?? "Could not save socials.");
      }
      setSocials({ ...EMPTY_SOCIALS, ...data.socials });
      setFollowers(data.socialFollowers);
      onSaved(data.socials, data.socialFollowers);
      setMessage("Socials saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save socials.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Add, edit, or delete this player's social accounts.</p>
      {NETWORKS.map((network) => (
        <div key={network} className="space-y-2">
          <SocialField
            network={network}
            value={socials[network]}
            followers={network === "website" ? 0 : followers[network] ?? 0}
            lookingUp={saving && network !== "website" && Boolean(socials[network].trim())}
            name={player.name}
            onChange={(value) => setSocials((current) => ({ ...current, [network]: value }))}
          />
          {socials[network].trim() ? (
            <button
              type="button"
              className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-muted"
              disabled={saving}
              onClick={() => {
                const next = { ...socials, [network]: "" };
                setSocials(next);
                void save(next);
              }}
            >
              Delete
            </button>
          ) : null}
        </div>
      ))}
      <button
        type="button"
        className="rounded-full bg-neon px-4 py-2 text-sm font-semibold text-desk disabled:opacity-40"
        disabled={saving}
        onClick={() => void save(socials)}
      >
        {saving ? "Saving…" : "Save socials"}
      </button>
      {message ? <p className="text-sm text-muted">{message}</p> : null}
    </div>
  );
}
