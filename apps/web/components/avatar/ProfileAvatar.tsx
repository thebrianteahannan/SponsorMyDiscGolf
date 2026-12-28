"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import useAvatar from "./useAvatar";
import { parseAvatar, type Avatar, type ShirtPrint } from "@/lib/game/avatar";
import { getAccessToken } from "@/lib/storage";

const AvatarPreview = dynamic(() => import("./AvatarPreview"), { ssr: false });
const AvatarEditor = dynamic(() => import("./AvatarEditor"), { ssr: false });

export default function ProfileAvatar() {
  const { avatar, save, loaded, error, shirtPrint } = useAvatar();
  const preview = useMemo(() => avatar && { ...avatar, ...shirtPrint }, [avatar, shirtPrint]);
  const [editing, setEditing] = useState(false);

  return (
    <section className="mx-auto mt-6 max-w-3xl px-4 sm:px-6">
      <div className="rounded-2xl border border-line bg-card p-5">
        <h2 className="mb-3 font-display text-2xl">My game avatar</h2>
        {!loaded ? <p className="text-sm text-muted">Loading avatar…</p> : editing ? (
          <AvatarEditor
            initial={avatar}
            loggedIn
            shirtPrint={shirtPrint}
            onSave={async (next) => {
              await save(next);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <div className={avatar ? "grid items-center gap-4 sm:grid-cols-[220px_1fr]" : ""}>
            {preview ? <AvatarPreview avatar={preview} className="h-64" /> : null}
            <div className="space-y-3">
              <p className="text-sm text-muted">
                {avatar ? "This is the character you play as in the disc golf game." : "Create a character to play as in the disc golf game."}
              </p>
              {error ? <p role="alert" className="text-sm text-[#ff8f8f]">{error}</p> : null}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setEditing(true)} className="rounded-full bg-neon px-4 py-2 text-sm font-semibold text-desk">
                  {avatar ? "Edit avatar" : "Create avatar"}
                </button>
                {avatar ? <Link href="/game" className="rounded-full border border-line px-4 py-2 text-sm font-semibold">Play game</Link> : null}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function PublicProfileAvatar({ slug, shirtPrint }: { slug: string; shirtPrint?: ShirtPrint }) {
  const [avatar, setAvatar] = useState<Avatar | null>(null);
  const shirtName = shirtPrint?.shirtName ?? "";
  const shirtSponsor = shirtPrint?.shirtSponsor ?? "";
  const preview = useMemo(() => avatar && { ...avatar, shirtName, shirtSponsor }, [avatar, shirtName, shirtSponsor]);

  useEffect(() => {
    const controller = new AbortController();
    const token = getAccessToken();
    void fetch(`/api/game/avatar?slug=${encodeURIComponent(slug)}`, {
      signal: controller.signal,
      cache: "no-store",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then(async (response) => {
        if (!response.ok) return null;
        return response.json() as Promise<{ avatar: unknown }>;
      })
      .then((data) => {
        if (!controller.signal.aborted) setAvatar(parseAvatar(data?.avatar));
      })
      .catch(() => {
        // The rest of the profile remains available if the avatar cannot load.
      });
    return () => controller.abort();
  }, [slug]);

  if (!preview) return null;
  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <h2 className="mb-3 font-display text-2xl">Game avatar</h2>
      <AvatarPreview avatar={preview} className="h-72" />
    </section>
  );
}
