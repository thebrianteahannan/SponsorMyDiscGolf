import type { PlayerProfile } from "@/lib/types";

export async function publishPublicProfile(profile: PlayerProfile) {
  const response = await fetch("/api/profiles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profile }),
  });
  if (!response.ok) {
    const data = (await response.json()) as { error?: string };
    throw new Error(data.error ?? "Could not publish that profile.");
  }
}
