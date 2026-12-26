"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import FormField from "@/components/FormField";
import PhotoPreview from "@/components/PhotoPreview";
import { isPdgaPhoto, sameSocial, type PhotoNetwork } from "@/lib/playerPhoto";
import type { PlayerProfile } from "@/lib/types";

const NETWORKS: PhotoNetwork[] = ["facebook", "instagram", "youtube", "tiktok"];

export default function ProfilePhotoField({
  profile,
  setProfile,
}: {
  profile: PlayerProfile;
  setProfile: Dispatch<SetStateAction<PlayerProfile>>;
}) {
  const [message, setMessage] = useState("");
  const pdga = isPdgaPhoto(profile.photoUrl);
  const choice = profile.photoChoice;

  useEffect(() => {
    if (choice?.source === "social" && choice.network && !sameSocial(choice.socialUrl, profile.socials[choice.network])) {
      setProfile((current) => ({
        ...current,
        photoChoice: null,
        photoUrl: isPdgaPhoto(current.photoUrl) ? current.photoUrl : "",
      }));
    }
  }, [choice, profile.socials, setProfile]);

  async function confirm(network: PhotoNetwork, checked: boolean) {
    setMessage("");
    if (!checked) {
      setProfile((current) => ({ ...current, photoChoice: null, photoUrl: isPdgaPhoto(current.photoUrl) ? current.photoUrl : "" }));
      return;
    }
    const socialUrl = profile.socials[network];
    setMessage(`Loading photo from ${network}…`);
    try {
      const response = await fetch("/api/social-followers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ network, url: socialUrl }),
      });
      const data = (await response.json()) as { photoUrl?: string };
      if (!response.ok || !data.photoUrl) {
        setMessage("No photo is available from that account.");
        return;
      }
      setProfile((current) => {
        if (!sameSocial(current.socials[network], socialUrl) || isPdgaPhoto(current.photoUrl)) return current;
        return {
          ...current,
          photoUrl: data.photoUrl!,
          photoChoice: { source: "social", photoUrl: data.photoUrl!, network, socialUrl },
        };
      });
      setMessage("");
    } catch {
      setMessage("Could not load the photo from that account.");
    }
  }

  if (pdga) {
    return (
      <div className="space-y-2">
        <p className="text-sm">Photo from PDGA</p>
        <PhotoPreview key={profile.photoUrl} url={profile.photoUrl} name={profile.name} />
      </div>
    );
  }

  const accounts = NETWORKS.filter((network) => profile.socials[network]?.trim());

  return (
    <div className="space-y-2">
      <FormField
        label="Photo URL"
        value={profile.photoUrl}
        onChange={(value) =>
          setProfile((current) => ({
            ...current,
            photoUrl: value,
            photoChoice: value.trim() ? { source: "manual", photoUrl: value.trim() } : null,
          }))
        }
      />
      <PhotoPreview key={profile.photoUrl} url={profile.photoUrl} name={profile.name} />
      {accounts.length ? (
        <div className="space-y-2 rounded-xl bg-inset px-3 py-3">
          <p className="text-sm text-muted">
            PDGA has no photo for you. You can use a social media photo after confirming that the account is yours.
          </p>
          {accounts.map((network) => {
            const checked = choice?.source === "social" && choice.network === network && sameSocial(choice.socialUrl, profile.socials[network]);
            return (
              <label key={network} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={Boolean(checked)}
                  onChange={(event) => void confirm(network, event.target.checked)}
                />
                <span className="break-all">
                  This {network} account is mine: {profile.socials[network]}
                </span>
              </label>
            );
          })}
        </div>
      ) : null}
      {message ? <p role="status" className="text-sm text-muted">{message}</p> : null}
    </div>
  );
}
