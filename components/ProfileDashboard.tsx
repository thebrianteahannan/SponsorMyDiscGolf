"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { isAdminPdga } from "@/lib/admin";
import MessageInbox from "@/components/MessageInbox";
import ProfileForm from "@/components/ProfileForm";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { getCurrentUser, getInquiriesForPlayer, refreshCurrentUser } from "@/lib/storage";
import type { ContactInquiry, UserAccount } from "@/lib/types";

export default function ProfileDashboard() {
  useBrowserStorage();
  const [user, setUser] = useState<UserAccount | null>(() => getCurrentUser());
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const createTestProfile = useSearchParams().get("create") === "1";

  useEffect(() => {
    const sync = () => {
      void refreshCurrentUser().then((next) => {
        setUser(next ?? getCurrentUser());
        if (next ?? getCurrentUser()) void getInquiriesForPlayer().then(setInquiries);
      });
    };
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

  if (createTestProfile && isAdminPdga(user.profile.pdgaNumber)) {
    return <ProfileForm key="admin-create-profile" />;
  }

  return (
    <div>
      <MessageInbox inquiries={inquiries} />
      <ProfileForm key={user.id} existing={user.profile} />
    </div>
  );
}
