"use client";

import CareerStats from "@/components/CareerStats";
import LocationRegion from "@/components/LocationRegion";

import { FavoriteBrandsDisplay } from "@/components/FavoriteBrandsField";

import Link from "next/link";
import AccomplishmentList from "@/components/AccomplishmentList";
import ContactForm from "@/components/ContactForm";
import ReportImpersonation from "@/components/ReportImpersonation";
import PastTournamentList from "@/components/PastTournamentList";
import RatingHistoryList from "@/components/RatingHistoryList";
import PlayerAvatar from "@/components/PlayerAvatar";
import { PublicProfileAvatar } from "@/components/avatar/ProfileAvatar";
import ProfileAces from "@/components/game/ProfileAces";
import ProfileLightning from "@/components/game/ProfileLightning";
import { shirtPrintFor } from "@/lib/game/avatar";
import SponsorRatingCard from "@/components/SponsorRatingCard";
import WorldsQualificationCard from "@/components/WorldsQualificationCard";
import SponsorScoreBadge from "@/components/SponsorScoreBadge";
import AdminPdgaUpdate from "@/components/AdminPdgaUpdate";
import AdminProfileSocials from "@/components/AdminProfileSocials";
import AdminSocialsUpdate from "@/components/AdminSocialsUpdate";
import { useEffect, useState } from "react";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { formatFollowers, interestLabel } from "@/lib/format";
import ProfileTournamentPlan from "@/components/ProfileTournamentPlan";
import { filledPaymentMethods, paymentHref, paymentLabel, paymentPublicId } from "@/lib/payments";
import { sponsorScore } from "@/lib/sponsorScore";
import { isAdminPdga } from "@/lib/admin";
import { getAccessToken, getCurrentUser } from "@/lib/storage";
import { openSponsorshipInterests } from "@/lib/blankProfile";
import { EMPTY_SOCIALS, type PlayerProfile } from "@/lib/types";

export default function PlayerProfileView({ slug }: { slug: string }) {
  useBrowserStorage();
  const [backlogPlayer, setBacklogPlayer] = useState<PlayerProfile | null>(null);
  const [loadingBacklog, setLoadingBacklog] = useState(true);
  const [adminPdga, setAdminPdga] = useState("");
  const [adminMode, setAdminMode] = useState(false);
  const player = backlogPlayer;
  const showAdmin = Boolean(adminPdga) && adminMode;

  useEffect(() => {
    const controller = new AbortController();
    setLoadingBacklog(true);
    const currentAdminPdga = getCurrentUser()?.profile.pdgaNumber ?? "";
    const viewingAsAdmin = isAdminPdga(currentAdminPdga);
    setAdminPdga(viewingAsAdmin ? currentAdminPdga : "");
    const adminQuery = viewingAsAdmin ? `&adminPdga=${encodeURIComponent(currentAdminPdga)}` : "";
    const token = getAccessToken();
    void fetch(`/api/players?slug=${encodeURIComponent(slug)}${adminQuery}`, {
      signal: controller.signal,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
      .then(async (response) => {
        if (!response.ok) {
          setBacklogPlayer(null);
          return;
        }
        const data = (await response.json()) as { player?: PlayerProfile };
        setBacklogPlayer(data.player ?? null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setBacklogPlayer(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingBacklog(false);
      });
    return () => controller.abort();
  }, [slug]);

  if (loadingBacklog) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <p className="text-muted">Loading player…</p>
      </div>
    );
  }

  const currentUser = getCurrentUser();
  const isOwner = Boolean(player && currentUser && player.id === currentUser.id);
  if (!player) {
    return (
      <div>
        {adminPdga && player ? (
          <AdminViewToggle adminMode={adminMode} onToggle={() => setAdminMode((current) => !current)} />
        ) : null}
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <h1 className="font-display text-3xl text-forest-dark">Profile not found</h1>
          <p className="mt-2 text-muted">That player is not in this demo directory.</p>
          <Link href="/players" className="mt-4 inline-block font-semibold text-forest">
            Back to seeking sponsors
          </Link>
          <div className="mt-6">
            <ReportImpersonation pdgaNumber="" slug={slug} />
          </div>
        </div>
      </div>
    );
  }

  const socials = (Object.keys(EMPTY_SOCIALS) as Array<keyof typeof EMPTY_SOCIALS>)
    .map((network) => [network, player.socials[network]?.trim() ?? ""] as const)
    .filter(([, url]) => url);
  const payments = filledPaymentMethods(player.paymentMethods);
  const score = sponsorScore(player);

  return (
    <div>
      {adminPdga ? (
        <AdminViewToggle adminMode={adminMode} onToggle={() => setAdminMode((current) => !current)} />
      ) : null}
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:px-6 lg:grid-cols-[1.4fr_0.8fr]">
      <div className="space-y-6">
        <section className="rounded-2xl border border-line bg-card p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <PlayerAvatar name={player.name} photoUrl={player.photoUrl} size="lg" />
            <div className="flex-1">
              <p className="text-sm uppercase tracking-wide text-gold">{player.division}</p>
              <h1 className="font-display text-4xl text-forest-dark">{player.name}</h1>
              {player.verified ? <p className="mt-1 text-sm font-semibold text-neon">✓ Verified PDGA player</p> : null}
              <p className="text-muted"><LocationRegion location={player.hometown} region={player.region} /></p>
              {player.hasProfile ? (
                <p className="mt-1 font-sport text-xs font-bold uppercase tracking-[0.14em] text-neon">
                  Seeking sponsors
                </p>
              ) : adminPdga || isOwner ? (
                <p className="mt-1 font-sport text-xs font-bold uppercase tracking-[0.14em] text-gold">
                  {isOwner || (player.id && !player.id.startsWith("pdga-")) ? "Private profile" : "No profile created"}
                </p>
              ) : null}
            </div>
            <SponsorScoreBadge player={player} size="lg" />
          </div>
          <p className="mt-4 text-charcoal/85">{player.bio}</p>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Rating" value={String(player.rating)} />
            <Stat label="Highest" value={String(player.highestRating || player.rating)} />
            <Stat
              label="PDGA #"
              value={player.pdgaNumber || "—"}
              href={player.pdgaNumber ? `https://www.pdga.com/player/${player.pdgaNumber}` : undefined}
            />
            <Stat label="Events this year" value={String(player.tournamentsPlayedThisYear)} />
            <Stat label="Upcoming" value={String(player.upcomingTournaments.length)} />
            <Stat label="Followers" value={score.followers ? formatFollowers(score.followers) : "—"} />
          </div>
          {showAdmin ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <AdminPdgaUpdate
                pdgaNumber={player.pdgaNumber}
                adminPdga={adminPdga}
                onUpdated={setBacklogPlayer}
              />
              <AdminSocialsUpdate
                pdgaNumber={player.pdgaNumber}
                adminPdga={adminPdga}
                onUpdated={setBacklogPlayer}
              />
            </div>
          ) : null}
        </section>

        {player.pdgaNumber ? (
          <section className="rounded-2xl border border-line bg-card p-5 [&>div]:mt-0 [&>div]:border-0 [&>div]:pt-0">
            <CareerStats profile={player} />
          </section>
        ) : null}

        <SponsorRatingCard player={player} />

        <Section title="Ratings history">
          <RatingHistoryList
            entries={player.ratingHistory ?? []}
            emptyLabel="No ratings history listed."
          />
        </Section>

        <WorldsQualificationCard player={player} />

        <Section title="Accomplishments">
          <AccomplishmentList
            items={player.accomplishments}
            emptyLabel="No accomplishments listed yet."
          />
        </Section>

        <ProfileTournamentPlan key={player.slug} player={player} isOwner={isOwner} />

        <Section title="Tournaments played this year">
          <PastTournamentList
            events={player.pastTournaments ?? []}
            emptyLabel="No completed tournaments this year."
          />
        </Section>

      </div>

      <aside className="space-y-6">
        <PublicProfileAvatar key={player.slug} slug={player.slug} shirtPrint={shirtPrintFor(player)} />
        <ProfileAces key={`aces-${player.slug}`} slug={player.slug} shirtPrint={shirtPrintFor(player)} />
        <ProfileLightning key={`lightning-${player.slug}`} slug={player.slug} shirtPrint={shirtPrintFor(player)} />
        <ProfileLightning key={`animal-${player.slug}`} kind="animal" slug={player.slug} shirtPrint={shirtPrintFor(player)} />
        <Section title="Sponsorship">
          {player.sponsorshipInterests.length ? (
            <>
              <p className="text-sm font-semibold text-forest-dark">Already sponsored</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {player.sponsorshipInterests.map((interest) => (
                  <span key={interest} className="rounded-full bg-inset px-3 py-1 text-sm">
                    {interestLabel(interest)}
                  </span>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">No current sponsors listed yet.</p>
          )}
          <p className="mt-4 text-sm font-semibold text-forest-dark">Still available</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {openSponsorshipInterests(player.sponsorshipInterests, player.division).map((interest) => (
              <span key={interest} className="rounded-full bg-inset px-3 py-1 text-sm">
                {interestLabel(interest)}
              </span>
            ))}
          </div>
        </Section>
        {player.favoriteBrands?.length || Object.values(player.favoriteBrandsByItem ?? {}).some((brands) => brands?.length) ? (
          <Section title="Favorite brands">
            <FavoriteBrandsDisplay player={player} />
          </Section>
        ) : null}
        {payments.length ? (
          <Section title="Sponsor this player">
            <p className="mb-3 text-sm text-muted">
              Send {player.name.split(" ")[0] || "this player"} sponsorship money through one of these accounts.
            </p>
            <ul className="space-y-2">
              {payments.map((method) => {
                const value = player.paymentMethods?.[method] ?? "";
                const href = paymentHref(method, value);
                const handle = paymentPublicId(method, value);
                const row = (
                  <>
                    <span>
                      <span className="block font-semibold">{paymentLabel(method)}</span>
                      <span className="text-sm text-muted">{handle}</span>
                    </span>
                    <span className="text-xs font-semibold uppercase tracking-wide text-forest">
                      {href ? "Send" : "Use Zelle"}
                    </span>
                  </>
                );
                return (
                  <li key={method}>
                    {href ? (
                      <a
                        href={href}
                        className="flex items-center justify-between gap-3 rounded-xl bg-inset px-3 py-2"
                        target="_blank"
                        rel="noreferrer"
                      >
                        {row}
                      </a>
                    ) : (
                      <div className="flex items-center justify-between gap-3 rounded-xl bg-inset px-3 py-2">{row}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Section>
        ) : null}
        <Section title="Socials">
          {showAdmin ? (
            <AdminProfileSocials
              key={`${player.pdgaNumber}:${player.socials.facebook}:${player.socials.instagram}:${player.socials.youtube}:${player.socials.tiktok}:${player.socials.website}`}
              player={player}
              adminPdga={adminPdga}
              onSaved={(nextSocials, nextFollowers) =>
                setBacklogPlayer((current) =>
                  current ? { ...current, socials: nextSocials, socialFollowers: nextFollowers } : current,
                )
              }
            />
          ) : socials.length ? (
            <ul className="space-y-2">
              {socials.map(([network, url]) => {
                const followers = network === "website" ? 0 : player.socialFollowers?.[network] ?? 0;
                return (
                  <li key={network} className="flex items-baseline justify-between gap-3">
                    <a href={url} className="font-semibold capitalize text-forest" target="_blank" rel="noreferrer">
                      {network}
                    </a>
                    {network === "website" ? null : (
                      <span className="text-sm text-muted">
                        {followers ? `${formatFollowers(followers)} followers` : "Followers unavailable"}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-muted">No social links yet.</p>
          )}
        </Section>
        <ContactForm player={player} />
        <ReportImpersonation key={player.pdgaNumber} pdgaNumber={player.pdgaNumber} slug={player.slug} />
      </aside>
      </div>
    </div>
  );
}

function AdminViewToggle({ adminMode, onToggle }: { adminMode: boolean; onToggle: () => void }) {
  return (
    <div className="mx-auto flex max-w-6xl justify-end px-4 pt-6 sm:px-6">
      <button
        type="button"
        aria-pressed={adminMode}
        className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
          adminMode ? "border-neon text-neon" : "border-line text-muted"
        }`}
        onClick={onToggle}
      >
        {adminMode ? "View as user" : "Show admin tools"}
      </button>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-2xl text-forest-dark">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Stat({ label, value, href }: { label: string; value: string; href?: string }) {
  return (
    <div className="rounded-xl bg-inset px-3 py-3">
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          className="font-sport text-3xl font-bold text-neon hover:underline"
        >
          {value}
        </a>
      ) : (
        <p className="font-sport text-3xl font-bold text-neon">{value}</p>
      )}
    </div>
  );
}

