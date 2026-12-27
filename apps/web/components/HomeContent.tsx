"use client";

import Image from "next/image";
import Link from "next/link";
import HeroDisc from "@/components/HeroDisc";
import HomeGamePromo from "@/components/HomeGamePromo";
import FeaturedTicker from "@/components/FeaturedTicker";
import { useEffect, useState } from "react";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import type { FeaturedResponse } from "@/lib/featuredTypes";
import { SPONSORSHIP_INTERESTS } from "@/lib/types";
import { interestLabel } from "@/lib/format";
import FeaturedPlayerGroups from "@/components/FeaturedPlayerGroups";

export default function HomeContent() {
  useBrowserStorage();
  const [featuredData, setFeaturedData] = useState<Pick<FeaturedResponse, "players" | "groups"> | null>(null);

  useEffect(() => {
    void fetch("/api/featured", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not load featured players.");
        const data = (await response.json()) as FeaturedResponse;
        setFeaturedData({ players: data.players ?? [], groups: data.groups });
      })
      .catch(() => setFeaturedData(null));
  }, []);

  return (
    <>
      <section className="relative overflow-hidden border-b border-line">
        <Image
          src="/hero-player.jpg"
          alt=""
          fill
          priority
          className="object-cover object-right opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-desk via-desk/75 to-desk/20" />
        <div className="relative mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:py-20 lg:pt-8">
          <div className="lg:self-start">
            <p className="font-sport text-sm font-bold uppercase tracking-[0.22em] text-gold">
              Players and sponsors, on one board
            </p>
            <h1 className="mt-4 max-w-2xl font-display text-5xl leading-[0.92] text-ink sm:text-7xl">
              Get seen.
              <span className="block text-neon">Get sponsored.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted">
              Publish rating, schedule, results, and media. Sponsors browse the
              board and reach out directly.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/profile"
                className="rounded-full bg-neon px-5 py-3 text-center font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk"
              >
                Create free profile
              </Link>
              <Link
                href="/players"
                className="rounded-full border border-line px-5 py-3 text-center font-sport text-sm font-bold uppercase tracking-[0.12em] text-ink"
              >
                Players seeking sponsors
              </Link>
            </div>
            <HomeGamePromo />
          </div>

          <div className="grid gap-5">
            <HeroDisc />
            {featuredData ? <FeaturedTicker data={featuredData} /> : null}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="font-display text-3xl text-ink">How it works</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["1", "Create a profile", "Add rating, schedule, accomplishments, videos, and what you need from a sponsor."],
            ["2", "Get discovered", "Sponsors browse the directory or the featured up-and-coming list."],
            ["3", "Start a conversation", "A sponsor sends a note. The player reads it after logging in."],
          ].map(([step, title, copy]) => (
            <div key={step} className="rounded-2xl border border-line bg-card p-5">
              <p className="font-sport text-sm font-bold uppercase tracking-[0.16em] text-neon">
                Step {step}
              </p>
              <h3 className="mt-2 font-display text-2xl text-ink">{title}</h3>
              <p className="mt-2 text-muted">{copy}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-3xl text-ink">Featured players</h2>
            <p className="mt-1 text-muted">This week&apos;s national top five pros and top five amateurs.</p>
          </div>
          <Link href="/featured" className="font-sport text-sm font-bold uppercase tracking-[0.12em] text-neon">
            View all players
          </Link>
        </div>
        {featuredData ? <FeaturedPlayerGroups data={featuredData} /> : null}
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6">
        <h2 className="font-display text-3xl text-ink">What Sponsors Provide</h2>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {SPONSORSHIP_INTERESTS.map((interest) => (
            <div key={interest} className="rounded-2xl border border-line bg-card p-5">
              <p className="font-sport text-sm font-bold uppercase tracking-[0.16em] text-gold">
                {interestLabel(interest)}
              </p>
            </div>
          ))}
        </div>
        {featuredData && (featuredData.players.length > 0 || featuredData.groups?.pro.length || featuredData.groups?.amateur.length) ? (
          <p className="mt-4 text-sm text-muted">
            Players can mark which items already have a sponsor, so new sponsors can see what is still open.
          </p>
        ) : null}
      </section>

      <section className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-14 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="font-display text-3xl text-ink">Start your disc golf sponsorship journey today.</h2>
            <p className="mt-2 text-muted">Create a profile, get a login, and keep every sponsor note in one inbox.</p>
          </div>
          <Link
            href="/profile"
            className="rounded-full bg-neon px-5 py-3 text-center font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk"
          >
            Create profile
          </Link>
        </div>
      </section>

      <section aria-labelledby="home-bottom-game-title" className="border-t border-line bg-gradient-to-r from-neon/10 via-card to-desk">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-14 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="mb-2 font-sport text-sm font-bold uppercase tracking-[0.22em] text-neon">Virtual disc golf</p>
            <h2 id="home-bottom-game-title" className="font-display text-3xl text-ink">Ready to take your next shot?</h2>
            <p className="mt-2 text-muted">Play a course, create your own holes, and try to land an ace in Virtual Disc Golf.</p>
          </div>
          <Link
            href="/game"
            className="shrink-0 rounded-full bg-neon px-5 py-3 text-center font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk transition hover:brightness-110"
          >
            Play Virtual Disc Golf
          </Link>
        </div>
      </section>
    </>
  );
}
