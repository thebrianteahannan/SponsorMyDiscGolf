"use client";

const SOURCES = [
  { id: "facebook", label: "Facebook" },
  { id: "instagram", label: "Instagram" },
  { id: "youtube", label: "YouTube" },
  { id: "tiktok", label: "TikTok" },
  { id: "web", label: "Web" },
  { id: "email", label: "Email" },
] as const;

function SourceIcon({ source }: { source: (typeof SOURCES)[number]["id"] }) {
  if (source === "facebook") {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="currentColor">
        <path d="M14.5 8.5V6.8c0-.7.5-1 1.1-1H17V3h-2.2C12.2 3 11 4.6 11 6.9v1.6H9v2.8h2V21h3.5v-9.7h2.3l.4-2.8h-2.7Z" />
      </svg>
    );
  }
  if (source === "instagram") {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.2" cy="6.8" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (source === "youtube") {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="currentColor">
        <path d="M22 12.2c0-2.3-.3-3.8-.6-4.6-.3-.8-.9-1.4-1.7-1.7C18.4 5.5 12 5.5 12 5.5s-6.4 0-7.7.4c-.8.3-1.4.9-1.7 1.7C2.3 8.4 2 9.9 2 12.2s.3 3.8.6 4.6c.3.8.9 1.4 1.7 1.7 1.3.4 7.7.4 7.7.4s6.4 0 7.7-.4c.8-.3 1.4-.9 1.7-1.7.3-.8.6-2.3.6-4.6ZM10 15.2V9.2l5.2 3-5.2 3Z" />
      </svg>
    );
  }
  if (source === "tiktok") {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="currentColor">
        <path d="M14.5 3c.4 2.4 1.8 4.1 4.2 4.4v2.5c-1.5 0-2.8-.5-4-1.3v6.2c0 3.3-2.6 5.7-5.8 5.7S3 18.1 3 14.8s2.6-5.7 5.8-5.7c.3 0 .7 0 1 .1v2.7c-.3-.1-.6-.2-1-.2-1.7 0-3.1 1.4-3.1 3.1s1.4 3.1 3.1 3.1 3.1-1.3 3.1-3.1V3h2.6Z" />
      </svg>
    );
  }
  if (source === "email") {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
        <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
        <path d="m4.5 7.5 7.5 6 7.5-6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.4 2.6 3.6 5.5 3.6 8.5s-1.2 5.9-3.6 8.5c-2.4-2.6-3.6-5.5-3.6-8.5s1.2-5.9 3.6-8.5Z" />
    </svg>
  );
}

export default function SocialLoader({
  message,
  source,
  seen,
  needEmail,
  networks,
}: {
  message: string;
  source: string;
  seen: string[];
  needEmail: boolean;
  networks?: string[];
}) {
  const sources = SOURCES.filter((item) => {
    if (!needEmail && item.id === "email") return false;
    if (networks?.length && item.id !== "web" && item.id !== "email" && !networks.includes(item.id)) return false;
    return true;
  });
  return (
    <div className="social-loader" role="status" aria-live="polite">
      <div className="social-scene" aria-hidden="true">
        <div className="social-glow" />
        <div className="social-orbit">
          <div className="social-cube">
            <div className="social-face social-face-front">f</div>
            <div className="social-face social-face-back">▶</div>
            <div className="social-face social-face-right">IG</div>
            <div className="social-face social-face-left">@</div>
            <div className="social-face social-face-top">SD</div>
            <div className="social-face social-face-bottom" />
          </div>
        </div>
        <div className="social-shadow" />
      </div>
      <div className="social-sources">
        {sources.map((item) => {
          const active = source === item.id;
          const done = seen.includes(item.id) && !active;
          return (
            <span
              key={item.id}
              className={`social-source${active ? " is-active" : ""}${done ? " is-done" : ""}`}
              title={item.label}
            >
              <SourceIcon source={item.id} />
              <span>{item.label}</span>
            </span>
          );
        })}
      </div>
      <div className="social-progress" aria-hidden="true">
        <div className="social-progress-bar" />
      </div>
      <p className="social-loader-message">
        {(message || "Searching for social accounts").replace(/\.+$/, "")}
        <span className="social-loader-dots" />
      </p>
    </div>
  );
}
