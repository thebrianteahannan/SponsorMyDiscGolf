"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { isAdminPdga } from "@/lib/admin";
import { getCurrentUser, logoutUser, refreshCurrentUser } from "@/lib/storage";
import type { UserAccount } from "@/lib/types";

const links = [
  { href: "/", label: "Home" },
  { href: "/players", label: "Players Seeking Sponsors" },
  { href: "/featured", label: "Featured Players" },
  { href: "/admin", label: "All Players" },
  { href: "/tournaments", label: "Tournaments" },
  { href: "/game", label: "Play Virtual Disc Golf" },
];

export default function Header() {
  useBrowserStorage();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<UserAccount | null>(null);
  const admin = isAdminPdga(user?.profile.pdgaNumber);

  useEffect(() => {
    setUser(getCurrentUser());
    void refreshCurrentUser().then(setUser);
  }, [pathname]);

  useEffect(() => {
    const update = () => setUser(getCurrentUser());
    window.addEventListener("sponsor-session-change", update);
    window.addEventListener("smdg-user", update);
    return () => {
      window.removeEventListener("sponsor-session-change", update);
      window.removeEventListener("smdg-user", update);
    };
  }, []);

  useLayoutEffect(() => {
    return () => setOpen(false);
  }, []);

  function handleLogout() {
    logoutUser();
    setOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-desk/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2 whitespace-nowrap text-ink">
          <span className="flex h-9 w-9 items-center justify-center rounded-md border border-neon bg-inset font-sport text-sm font-bold text-neon">
            SD
          </span>
          <span className="font-display text-lg leading-tight tracking-[0.08em] sm:text-xl">
            Sponsor My Disc Golf
          </span>
        </Link>

        <nav className="hidden max-w-full flex-wrap items-center gap-x-4 gap-y-2 whitespace-nowrap xl:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`font-sport text-sm font-bold uppercase tracking-[0.12em] ${
                pathname === link.href ? "text-neon" : "text-muted hover:text-neon"
              }`}
            >
              {link.label}
            </Link>
          ))}
          {admin ? (
            <>
              <Link
                href="/admin/socials"
                className={`font-sport text-sm font-bold uppercase tracking-[0.12em] ${
                  pathname === "/admin/socials" ? "text-neon" : "text-muted hover:text-neon"
                }`}
              >
                Player&apos;s Socials
              </Link>
              <Link
                href="/admin/verification"
                className={`font-sport text-sm font-bold uppercase tracking-[0.12em] ${
                  pathname === "/admin/verification" ? "text-neon" : "text-muted hover:text-neon"
                }`}
              >
                Payment Review
              </Link>
              <Link
                href="/admin/ads"
                className={`font-sport text-sm font-bold uppercase tracking-[0.12em] ${
                  pathname === "/admin/ads" ? "text-neon" : "text-muted hover:text-neon"
                }`}
              >
                Ad Review
              </Link>
            </>
          ) : null}
          {user ? (
            <>
              <Link
                href={user.sponsor ? "/sponsors" : "/profile"}
                className={`font-sport text-sm font-bold uppercase tracking-[0.12em] ${
                  pathname === (user.sponsor ? "/sponsors" : "/profile") ? "text-neon" : "text-muted hover:text-neon"
                }`}
              >
                {user.sponsor ? "My Ads" : "My Profile"}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-muted hover:text-neon"
              >
                Log Out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className={`rounded-full border border-gold px-4 py-2 font-sport text-sm font-bold uppercase tracking-[0.12em] ${
                  pathname === "/login" ? "text-gold" : "text-gold hover:bg-gold/10"
                }`}
              >
                Log in
              </Link>
              <Link
                href="/profile"
                className="rounded-full bg-neon px-4 py-2 font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk hover:bg-[#6bff92]"
              >
                Create profile
              </Link>
            </>
          )}
        </nav>

        <button
          type="button"
          className="rounded-md border border-line px-3 py-2 font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink xl:hidden"
          aria-expanded={open}
          aria-label="Toggle menu"
          onClick={() => setOpen((value) => !value)}
        >
          Menu
        </button>
      </div>

      {open ? (
        <nav className="border-t border-line px-4 py-3 xl:hidden">
          <div className="flex flex-col gap-3">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
                onClick={() => setOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            {admin ? (
              <>
                <Link
                  href="/admin/socials"
                  className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
                  onClick={() => setOpen(false)}
                >
                  Player&apos;s Socials
                </Link>
                <Link
                  href="/admin/verification"
                  className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
                  onClick={() => setOpen(false)}
                >
                  Payment Review
                </Link>
                <Link
                  href="/admin/ads"
                  className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
                  onClick={() => setOpen(false)}
                >
                  Ad Review
                </Link>
              </>
            ) : null}
            {user ? (
              <>
                <Link
                  href={user.sponsor ? "/sponsors" : "/profile"}
                  className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
                  onClick={() => setOpen(false)}
                >
                  {user.sponsor ? "My Ads" : "My Profile"}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-left font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
                >
                  Log Out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
                  onClick={() => setOpen(false)}
                >
                  Log in
                </Link>
                <Link
                  href="/profile"
                  className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-neon"
                  onClick={() => setOpen(false)}
                >
                  Create profile
                </Link>
              </>
            )}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
