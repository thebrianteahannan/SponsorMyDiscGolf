import Link from "next/link";

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-line bg-desk text-ink">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="font-display text-lg tracking-[0.08em]">Sponsor My Disc Golf</p>
        <p className="text-sm text-muted">
          A place for players to show their value and for sponsors to find them.
        </p>
        <Link href="/sponsors" className="text-sm font-semibold text-neon">Advertise in Virtual Disc Golf</Link>
      </div>
    </footer>
  );
}
