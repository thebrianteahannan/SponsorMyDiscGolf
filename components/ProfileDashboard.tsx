"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import MessageInbox from "@/components/MessageInbox";
import ProfileForm from "@/components/ProfileForm";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { getCurrentUser, getInquiriesForPlayer } from "@/lib/storage";
import type { UserAccount } from "@/lib/types";

export default function ProfileDashboard() {
  useBrowserStorage();
  const [user, setUser] = useState<UserAccount | null>(() => getCurrentUser());

  useEffect(() => {
    const sync = () => setUser(getCurrentUser());
    sync();
    window.addEventListener("pageshow", sync);
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  if (!user) {
    return (
      <div>
        <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
          <p className="rounded-2xl border border-line bg-card p-4 text-sm text-muted">
            Already have a profile?{" "}
            <Link href="/login" className="font-semibold text-forest">
              Log in
            </Link>{" "}
            to edit it and read your messages.
          </p>
        </div>
        <ProfileForm key="new-profile" />
      </div>
    );
  }

  return (
    <div>
      <MessageInbox inquiries={getInquiriesForPlayer(user.id)} />
      <ProfileForm key={user.id} existing={user.profile} />
    </div>
  );
}
