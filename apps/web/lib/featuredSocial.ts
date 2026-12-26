import type { SocialSnapshot } from "@/lib/featuredTypes";
import { parseFollowers } from "@/lib/findSocials";
import { fetchSocialProfileHtml } from "@/lib/socialLookup";
import type { SocialFollowers, SocialLinks } from "@/lib/types";

const NETWORKS = ["instagram", "youtube", "tiktok", "facebook"] as const;

export function storedSocials(links?: SocialLinks | null, followers?: SocialFollowers | null): SocialSnapshot {
  const snapshot: SocialSnapshot = {};
  for (const network of NETWORKS) {
    const url = links?.[network]?.trim() ?? "";
    if (url) snapshot[network] = { url, followers: Number(followers?.[network]) || 0, posts: null };
  }
  return snapshot;
}

function postCount(network: string, html: string): number | null {
  if (network === "tiktok") {
    const match = html.match(/"videoCount":"?(\d+)/);
    return match ? Number(match[1]) : null;
  }
  if (network === "instagram") {
    const match =
      html.match(/\\?"edge_owner_to_timeline_media\\?":\{\\?"count\\?":(\d+)/) ??
      html.match(/\\?"media_count\\?":(\d+)/);
    if (match) return Number(match[1]);
    const description = html.match(/[\d,.]+\s+Followers?,\s*[\d,.]+\s+Following,\s*([\d,]+)\s+Posts/i);
    return description ? Number(description[1].replace(/,/g, "")) : null;
  }
  return null;
}

export async function refreshFeaturedSocials(
  current: Record<string, SocialSnapshot>,
  previous: Record<string, SocialSnapshot>,
) {
  const result: Record<string, SocialSnapshot> = {};
  const tasks: Array<{ id: string; network: (typeof NETWORKS)[number] }> = [];
  for (const [id, accounts] of Object.entries(current)) {
    result[id] = {};
    for (const network of NETWORKS) {
      const account = accounts[network];
      if (!account) continue;
      const old = previous[id]?.[network];
      result[id][network] =
        old && old.url === account.url
          ? { url: account.url, followers: account.followers || old.followers, posts: old.posts }
          : { ...account };
      tasks.push({ id, network });
    }
  }

  const deadline = Date.now() + 45000;
  let next = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < tasks.length && Date.now() < deadline) {
        const { id, network } = tasks[next++];
        const account = result[id][network];
        try {
          let timer: ReturnType<typeof setTimeout> | undefined;
          const html = await Promise.race([
            fetchSocialProfileHtml(network, account.url),
            new Promise<string>((resolve) => {
              timer = setTimeout(() => resolve(""), Math.max(1, Math.min(8000, deadline - Date.now())));
            }),
          ]);
          if (timer) clearTimeout(timer);
          if (!html) continue;
          const followers = parseFollowers(network, html);
          if (followers > 0) account.followers = followers;
          const posts = postCount(network, html);
          if (posts !== null) account.posts = posts;
        } catch {
          // Keep the last known social counts when a network is unavailable.
        }
      }
    }),
  );
  return result;
}
