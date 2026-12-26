import { getAccessToken } from "@/lib/storage";
import type { PlayerProfile } from "@/lib/types";

export async function publishPublicProfile(profile: PlayerProfile) {
  const token = getAccessToken();
  const response = await fetch("/api/profiles", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ profile }),
  });
  if (!response.ok) {
    const data = (await response.json()) as { error?: string };
    throw new Error(data.error ?? "Could not publish that profile.");
  }
}
