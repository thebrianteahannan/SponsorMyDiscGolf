import { curlText, parseFollowers, parseSocialPhoto } from "@/lib/findSocials";
import type { SocialLinks } from "@/lib/types";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const FACEBOOK_CRAWLER_UA = "facebookexternalhit/1.1";

function handleFromUrl(url: string) {
  try {
    const parts = new URL(url).pathname.split("/").filter(Boolean);
    return (parts[0] ?? "").replace(/^@/, "");
  } catch {
    return "";
  }
}

function hrefFor(url: string) {
  const trimmed = url.trim();
  if (!trimmed) return "";
  const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(href);
    const part = parsed.pathname.split("/").filter(Boolean);
    if (/(^|\.)youtube\.com$/i.test(parsed.hostname) && part.length === 1 && !part[0].startsWith("@") && !/^UC[\w-]{20,}$/.test(part[0])) {
      parsed.pathname = `/@${part[0]}`;
    }
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return href;
  }
}

export async function fetchSocialProfileHtml(network: keyof SocialLinks, url: string) {
  const href = hrefFor(url);
  if (!href || network === "website") return "";
  if (network === "facebook") {
    try {
      const html = await curlText(href, FACEBOOK_CRAWLER_UA);
      if (html && parseFollowers(network, html)) return html;
    } catch {
      // Fall through to the public page plugin if the crawler fetch is blocked.
    }
    try {
      const plugin = await curlText(
        `https://www.facebook.com/plugins/page.php?href=${encodeURIComponent(href)}`,
      );
      if (plugin && parseFollowers(network, plugin)) return plugin;
    } catch {
      // Fall through to the mobile profile fetch.
    }
    try {
      const html = await curlText(href, IPHONE_UA);
      if (html && parseFollowers(network, html)) return html;
      if (html && html.length > 20000 && !/^facebook\b/i.test(html.match(/<title>([^<]+)/)?.[1] ?? "")) {
        return html;
      }
    } catch {
      // Fall through to the default desktop fetch.
    }
  }
  if (network === "instagram") {
    const handle = handleFromUrl(href);
    if (handle) {
      try {
        const embed = await curlText(`https://www.instagram.com/${handle}/embed/`, "Mozilla/5.0");
        if (embed.includes("edge_followed_by") || embed.includes("followers_count") || parseFollowers(network, embed)) {
          return embed;
        }
      } catch {
        // Fall through to the profile page if the embed is unavailable.
      }
    }
  }
  try {
    return await curlText(href);
  } catch {
    return "";
  }
}

export async function lookupSocialFollowers(network: keyof SocialLinks, url: string) {
  if (!url.trim() || network === "website") return 0;
  return parseFollowers(network, await fetchSocialProfileHtml(network, url));
}

export async function lookupSocialPhoto(network: keyof SocialLinks, url: string) {
  if (!url.trim() || network === "website") return "";
  return parseSocialPhoto(await fetchSocialProfileHtml(network, url));
}
