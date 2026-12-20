"use client";

import Link from "next/link";
import MessageInbox from "@/components/MessageInbox";
import ProfileForm from "@/components/ProfileForm";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { getCurrentUser, getInquiriesForPlayer } from "@/lib/storage";

export default function ProfileDashboard() {
  useBrowserStorage();
  const user = getCurrentUser();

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
        <ProfileForm />
      </div>
    );
  }

  return (
    <div>
      <MessageInbox inquiries={getInquiriesForPlayer(user.id)} />
      <ProfileForm existing={user.profile} />
    </div>
  );
}
