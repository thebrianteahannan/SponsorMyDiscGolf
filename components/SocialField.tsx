"use client";

import { formatFollowers } from "@/lib/format";
import type { SocialLinks } from "@/lib/types";

function socialHref(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function findHref(network: keyof SocialLinks, name: string) {
  const query = encodeURIComponent(name.trim());
  if (network === "facebook") {
    return query ? `https://www.facebook.com/search/top/?q=${query}` : "https://www.facebook.com";
  }
  if (network === "instagram") {
    return query ? `https://www.instagram.com/explore/search/keyword/?q=${query}` : "https://www.instagram.com";
  }
  if (network === "youtube") {
    return query ? `https://www.youtube.com/results?search_query=${query}` : "https://www.youtube.com";
  }
  if (network === "tiktok") {
    return query ? `https://www.tiktok.com/search?q=${query}` : "https://www.tiktok.com";
  }
  return query ? `https://www.google.com/search?q=${query}` : "https://www.google.com";
}

function SocialIcon({ network }: { network: keyof SocialLinks }) {
  const common = "h-5 w-5 shrink-0 text-forest";
  if (network === "instagram") {
    return (
      <svg viewBox="0 0 24 24" className={common} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.2" cy="6.8" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (network === "youtube") {
    return (
      <svg viewBox="0 0 24 24" className={common} aria-hidden="true" fill="currentColor">
        <path d="M22 12.2c0-2.3-.3-3.8-.6-4.6-.3-.8-.9-1.4-1.7-1.7C18.4 5.5 12 5.5 12 5.5s-6.4 0-7.7.4c-.8.3-1.4.9-1.7 1.7C2.3 8.4 2 9.9 2 12.2s.3 3.8.6 4.6c.3.8.9 1.4 1.7 1.7 1.3.4 7.7.4 7.7.4s6.4 0 7.7-.4c.8-.3 1.4-.9 1.7-1.7.3-.8.6-2.3.6-4.6ZM10 15.2V9.2l5.2 3-5.2 3Z" />
      </svg>
    );
  }
  if (network === "tiktok") {
    return (
      <svg viewBox="0 0 24 24" className={common} aria-hidden="true" fill="currentColor">
        <path d="M14.5 3c.4 2.4 1.8 4.1 4.2 4.4v2.5c-1.5 0-2.8-.5-4-1.3v6.2c0 3.3-2.6 5.7-5.8 5.7S3 18.1 3 14.8s2.6-5.7 5.8-5.7c.3 0 .7 0 1 .1v2.7c-.3-.1-.6-.2-1-.2-1.7 0-3.1 1.4-3.1 3.1s1.4 3.1 3.1 3.1 3.1-1.3 3.1-3.1V3h2.6Z" />
      </svg>
    );
  }
  if (network === "facebook") {
    return (
      <svg viewBox="0 0 24 24" className={common} aria-hidden="true" fill="currentColor">
        <path d="M14.5 8.5V6.8c0-.7.5-1 1.1-1H17V3h-2.2C12.2 3 11 4.6 11 6.9v1.6H9v2.8h2V21h3.5v-9.7h2.3l.4-2.8h-2.7Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={common} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.6 3.6 5.5 3.6 8.5s-1.2 5.9-3.6 8.5c-2.4-2.6-3.6-5.5-3.6-8.5s1.2-5.9 3.6-8.5Z" />
    </svg>
  );
}

export default function SocialField({
  network,
  value,
  followers,
  lookingUp,
  name = "",
  onChange,
}: {
  network: keyof SocialLinks;
  value: string;
  followers: number;
  lookingUp: boolean;
  name?: string;
  onChange: (value: string) => void;
}) {
  const href = socialHref(value);
  const actionHref = href || findHref(network, name);
  const showFollowers = network !== "website" && Boolean(href);

  return (
    <div>
      <div className="flex items-center gap-2 text-sm capitalize">
        <SocialIcon network={network} />
        {network}
      </div>
      <div className="mt-1 flex items-center gap-2">
        <input
          aria-label={network}
          className="min-w-0 flex-1 rounded-lg border border-line bg-inset px-3 py-2"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-forest"
          onClick={() => {
            window.open(actionHref, "_blank", "noopener,noreferrer");
          }}
        >
          {href ? "Open" : "Find"}
        </button>
      </div>
      {showFollowers ? (
        <p className="mt-1 text-xs text-muted">
          {lookingUp
            ? "Looking up followers…"
            : followers
              ? `${formatFollowers(followers)} followers`
              : "Follower count not found"}
        </p>
      ) : null}
    </div>
  );
}
