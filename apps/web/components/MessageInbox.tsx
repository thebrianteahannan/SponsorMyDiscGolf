"use client";

import { useEffect, useState } from "react";
import { formatDate, interestLabel } from "@/lib/format";
import type { ContactInquiry } from "@/lib/types";

function seenKey(userId: string) {
  return `smdg-seen-inquiries-${userId}`;
}

function readSeen(userId: string) {
  try {
    const raw = window.localStorage.getItem(seenKey(userId));
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set<string>();
  }
}

function writeSeen(userId: string, ids: string[]) {
  window.localStorage.setItem(seenKey(userId), JSON.stringify(ids));
}

function MessageCard({ inquiry }: { inquiry: ContactInquiry }) {
  return (
    <article className="rounded-2xl border border-line bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-forest-dark">{inquiry.name}</h3>
          <p className="text-sm text-muted">
            {inquiry.email}
            {inquiry.organization ? ` · ${inquiry.organization}` : ""}
          </p>
        </div>
        <p className="text-sm text-muted">{formatDate(inquiry.createdAt.slice(0, 10))}</p>
      </div>
      <p className="mt-2 text-sm font-semibold text-forest">
        {inquiry.offerType === "general" ? "General inquiry" : interestLabel(inquiry.offerType)}
      </p>
      <p className="mt-2 text-charcoal/85">{inquiry.message}</p>
    </article>
  );
}

export default function MessageInbox({
  inquiries,
  userId,
}: {
  inquiries: ContactInquiry[];
  userId: string;
}) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSeen(readSeen(userId));
    setReady(true);
  }, [userId]);

  const unread = ready ? inquiries.filter((inquiry) => !seen.has(inquiry.id)) : [];
  const visible = open ? inquiries : unread;

  function toggle() {
    setOpen((current) => {
      const next = !current;
      if (next) {
        const ids = inquiries.map((inquiry) => inquiry.id);
        writeSeen(userId, ids);
        setSeen(new Set(ids));
      }
      return next;
    });
  }

  return (
    <section className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl text-forest-dark">Messages</h2>
        <button
          type="button"
          className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
          aria-expanded={open}
          onClick={toggle}
        >
          {open ? "Hide messages" : unread.length ? `Show messages · ${unread.length} new` : "Show messages"}
        </button>
      </div>
      <p className="mt-2 text-muted">Sponsors who contact you from your public profile show up here.</p>
      {visible.length ? (
        <div className="mt-4 space-y-3">
          {visible.map((inquiry) => (
            <MessageCard key={inquiry.id} inquiry={inquiry} />
          ))}
        </div>
      ) : open ? (
        <p className="mt-4 rounded-2xl border border-line bg-card p-5 text-muted">No messages yet.</p>
      ) : null}
    </section>
  );
}
