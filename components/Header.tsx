"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { isAdminPdga } from "@/lib/admin";
import { getCurrentUser, logoutUser, refreshCurrentUser } from "@/lib/storage";
import type { UserAccount } from "@/lib/types";

const links = [
  { href: "/players", label: "Discover" },
  { href: "/featured", label: "Featured" },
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
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-ink">
          <span className="flex h-9 w-9 items-center justify-center rounded-md border border-neon bg-inset font-sport text-sm font-bold text-neon">
            SD
          </span>
          <span className="font-display text-lg leading-tight tracking-[0.08em] sm:text-xl">
            Sponsor My Disc Golf
          </span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex">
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
                href="/admin"
                className={`font-sport text-sm font-bold uppercase tracking-[0.12em] ${
                  pathname === "/admin" ? "text-neon" : "text-muted hover:text-neon"
                }`}
              >
                Admin
              </Link>
              <Link
                href="/admin/socials"
                className={`font-sport text-sm font-bold uppercase tracking-[0.12em] ${
                  pathname === "/admin/socials" ? "text-neon" : "text-muted hover:text-neon"
                }`}
              >
                Socials
              </Link>
            </>
          ) : null}
          {user ? (
            <>
              <Link
                href="/profile"
                className={`font-sport text-sm font-bold uppercase tracking-[0.12em] ${
                  pathname === "/profile" ? "text-neon" : "text-muted hover:text-neon"
                }`}
              >
                My Profile
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-muted hover:text-neon"
              >
                Log out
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
          className="rounded-md border border-line px-3 py-2 font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink md:hidden"
          aria-expanded={open}
          aria-label="Toggle menu"
          onClick={() => setOpen((value) => !value)}
        >
          Menu
        </button>
      </div>

      {open ? (
        <nav className="border-t border-line px-4 py-3 md:hidden">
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
                  href="/admin"
                  className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
                  onClick={() => setOpen(false)}
                >
                  Admin
                </Link>
                <Link
                  href="/admin/socials"
                  className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
                  onClick={() => setOpen(false)}
                >
                  Socials
                </Link>
              </>
            ) : null}
            {user ? (
              <>
                <Link
                  href="/profile"
                  className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
                  onClick={() => setOpen(false)}
                >
                  My Profile
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-left font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
                >
                  Log out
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
