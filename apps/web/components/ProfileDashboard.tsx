"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AccountSecurity from "@/components/AccountSecurity";
import ProfileAvatar from "@/components/avatar/ProfileAvatar";
import ProfileAces from "@/components/game/ProfileAces";
import ProfileLightning from "@/components/game/ProfileLightning";
import SpinDyeCollection from "@/components/SpinDyeCollection";
import { securityRequest } from "@/lib/securityClient";
import MessageInbox from "@/components/MessageInbox";
import ProfileForm from "@/components/ProfileForm";
import { returnsToGame } from "@/components/game/gameReturn";
import ProfileSectionNav from "@/components/ProfileSectionNav";
import ProfileTournamentPlan from "@/components/ProfileTournamentPlan";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { getCurrentUser, getInquiriesForPlayer, refreshCurrentUser } from "@/lib/storage";
import type { ContactInquiry, UserAccount } from "@/lib/types";

export default function ProfileDashboard() {
  useBrowserStorage();
  const [user, setUser] = useState<UserAccount | null>(() => getCurrentUser());
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [verification, setVerification] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    void securityRequest<{ status: string }>("/api/security")
      .then((data) => {
        if (active) setVerification(data.status);
      })
      .catch(() => {
        if (active) setVerification("error");
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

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

  if (user?.sponsor) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Link href="/sponsors" className="text-neon underline">Go to your sponsor dashboard</Link>
      </main>
    );
  }

  if (!user) {
    return (
      <div>
        <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-6">
          <p className="rounded-2xl border border-line bg-card p-4 text-sm text-muted">
            Already have a profile?{" "}
            <Link href={returnsToGame() ? "/login?returnTo=game" : "/login"} className="font-semibold text-forest">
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
      {verification === "approved" ? <ProfileSectionNav /> : null}
      <MessageInbox inquiries={inquiries} userId={user.id} />
      {verification && verification !== "frozen" && verification !== "removed" && verification !== "error" ? (
        <ProfileForm
          key={user.id}
          existing={user.profile}
          afterRegistered={verification === "approved" ? (
            <div className="mt-6">
              <p className="mb-4 text-sm text-muted">Changes to your tournament plan save automatically.</p>
              <ProfileTournamentPlan key={user.id} player={user.profile} isOwner showScheduled={false} />
            </div>
          ) : null}
        />
      ) : null}
      <ProfileAvatar key={`avatar-${user.id}`} />
      <ProfileAces key={`aces-${user.id}`} userId={user.id} />
      <ProfileLightning key={`lightning-${user.id}`} userId={user.id} />
      <ProfileLightning key={`animal-${user.id}`} kind="animal" userId={user.id} />
      <AccountSecurity key={`security-${user.id}`} />
      <div className="pb-10">
        <SpinDyeCollection key={`spin-dyes-${user.id}`} />
      </div>
    </div>
  );
}
