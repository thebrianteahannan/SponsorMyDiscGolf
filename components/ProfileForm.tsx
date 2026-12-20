"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AccomplishmentList from "@/components/AccomplishmentList";
import FormField from "@/components/FormField";
import PhotoPreview from "@/components/PhotoPreview";
import PastTournamentList from "@/components/PastTournamentList";
import RatingHistoryList from "@/components/RatingHistoryList";
import SocialField from "@/components/SocialField";
import SponsorScoreBadge from "@/components/SponsorScoreBadge";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import {
  emailTaken,
  getCurrentUser,
  registerUser,
  saveUserProfile,
  uniqueSlug,
} from "@/lib/storage";
import {
  DIVISIONS,
  EMPTY_SOCIALS,
  SPONSORSHIP_INTERESTS,
  type Division,
  type PlayerProfile,
  type SocialLinks,
  type SponsorshipInterest,
  type Tournament,
} from "@/lib/types";
import { formatDate, interestLabel } from "@/lib/format";
import { applyPdgaLookup, importPdgaProfile } from "@/lib/importPdga";
import { blankProfile, emptyTournament } from "@/lib/blankProfile";

export default function ProfileForm({ existing }: { existing?: PlayerProfile }) {
  useBrowserStorage();
  const router = useRouter();
  const [profile, setProfile] = useState<PlayerProfile>(existing ?? blankProfile());
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [lookingUpFollowers, setLookingUpFollowers] = useState<Partial<Record<keyof SocialLinks, boolean>>>({});
  const [pdgaMessage, setPdgaMessage] = useState("");
  const [loadingPdga, setLoadingPdga] = useState(false);
  const [pdgaLoaded, setPdgaLoaded] = useState(Boolean(existing));
  const lastPdgaLookup = useRef(existing?.pdgaNumber ?? "");
  const lastFollowerLookup = useRef<Partial<Record<keyof SocialLinks, string>>>({});

  function update<K extends keyof PlayerProfile>(key: K, value: PlayerProfile[K]) {
    setProfile((current) => ({ ...current, [key]: value }));
  }

  function updateTournament(index: number, key: keyof Tournament, value: string) {
    setProfile((current) => ({
      ...current,
      upcomingTournaments: current.upcomingTournaments.map((event, eventIndex) =>
        eventIndex === index ? { ...event, [key]: value } : event,
      ),
    }));
  }

  async function importFromPdga(rawNumber: string) {
    const pdgaNumber = rawNumber.replace(/\D/g, "");
    if (pdgaNumber.length < 3 || pdgaNumber === lastPdgaLookup.current) return;

    lastPdgaLookup.current = pdgaNumber;
    setLoadingPdga(true);
    try {
      const data = await importPdgaProfile(
        pdgaNumber,
        setPdgaMessage,
        () => lastPdgaLookup.current === pdgaNumber,
      );
      if (!data) return;
      setProfile((current) => applyPdgaLookup({ ...current, pdgaNumber }, data, !existing));
      setPdgaLoaded(true);
    } catch (error) {
      setPdgaMessage(error instanceof Error ? error.message : "Could not reach the PDGA scraper service.");
    } finally {
      setLoadingPdga(false);
    }
  }

  async function lookupFollowers(network: keyof SocialLinks, url: string) {
    if (network === "website") return;
    lastFollowerLookup.current[network] = url;
    if (!url) {
      setProfile((current) => ({
        ...current,
        socialFollowers: { ...(current.socialFollowers ?? { instagram: 0, youtube: 0, tiktok: 0, facebook: 0 }), [network]: 0 },
      }));
      return;
    }

    setLookingUpFollowers((current) => ({ ...current, [network]: true }));
    try {
      const response = await fetch("/api/social-followers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ network, url }),
      });
      const data = (await response.json()) as { followers?: number; photoUrl?: string };
      if (lastFollowerLookup.current[network] !== url) return;
      setProfile((current) => ({
        ...current,
        photoUrl: current.photoUrl || data.photoUrl || "",
        socialFollowers: {
          ...(current.socialFollowers ?? { instagram: 0, youtube: 0, tiktok: 0, facebook: 0 }),
          [network]: data.followers ?? 0,
        },
      }));
    } catch {
      if (lastFollowerLookup.current[network] !== url) return;
      setProfile((current) => ({
        ...current,
        socialFollowers: {
          ...(current.socialFollowers ?? { instagram: 0, youtube: 0, tiktok: 0, facebook: 0 }),
          [network]: 0,
        },
      }));
    } finally {
      setLookingUpFollowers((current) => ({ ...current, [network]: false }));
    }
  }

  useEffect(() => {
    const pdgaNumber = profile.pdgaNumber.replace(/\D/g, "");
    if (pdgaNumber.length < 3) return;
    const timer = window.setTimeout(() => {
      void importFromPdga(pdgaNumber);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [profile.pdgaNumber]);

  useEffect(() => {
    const networks = ["instagram", "youtube", "tiktok", "facebook"] as const;
    const timers = networks.map((network) => {
      const url = profile.socials[network].trim();
      if (lastFollowerLookup.current[network] === url) return undefined;
      return window.setTimeout(() => {
        void lookupFollowers(network, url);
      }, 700);
    });
    return () => timers.forEach((timer) => timer && window.clearTimeout(timer));
  }, [profile.socials.instagram, profile.socials.youtube, profile.socials.tiktok, profile.socials.facebook]);

  function toggleInterest(interest: SponsorshipInterest) {
    setProfile((current) => {
      const selected = current.sponsorshipInterests.includes(interest)
        ? current.sponsorshipInterests.filter((item) => item !== interest)
        : [...current.sponsorshipInterests, interest];
      return { ...current, sponsorshipInterests: selected };
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!profile.name.trim() || !profile.hometown.trim()) {
      setError("Name and hometown are required.");
      return;
    }
    if (profile.contactEmail.trim() && !profile.contactEmail.includes("@")) {
      setError("Enter a valid contact email, or leave it blank.");
      return;
    }

    if (!existing) {
      if (password.length < 6) {
        setError("Choose a password with at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    const currentUser = getCurrentUser();
    if (existing && profile.contactEmail.trim() && emailTaken(profile.contactEmail, currentUser?.id)) {
      setError("An account with that email already exists.");
      return;
    }

    const slug = uniqueSlug(profile.name, existing?.slug);
    const nextProfile: PlayerProfile = {
      ...profile,
      id: existing?.id ?? "",
      slug,
      name: profile.name.trim(),
      hometown: profile.hometown.trim(),
      contactEmail: profile.contactEmail.trim().toLowerCase(),
      upcomingTournaments: profile.upcomingTournaments.filter(
        (item) => item.name.trim() && item.date && item.location.trim(),
      ),
      pastTournaments: (profile.pastTournaments ?? []).filter((item) => item.name.trim() && item.date),
      accomplishments: profile.accomplishments,
      sponsorshipOther: profile.sponsorshipInterests.includes("other")
        ? (profile.sponsorshipOther ?? "").trim()
        : "",
      isUserProfile: true,
    };

    setPending(true);
    try {
      if (existing) {
        saveUserProfile(nextProfile);
      } else {
        await registerUser(nextProfile.contactEmail, password, nextProfile);
      }
      router.push(`/players/${slug}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your profile.");
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-4xl text-forest-dark">
        {existing ? "Edit your profile" : "Create your profile"}
      </h1>
      <p className="mt-2 text-muted">
        {existing
          ? "This is the page sponsors will use to decide whether to reach out."
          : "Creating a profile also creates your login, so you can come back to edit it and read messages."}
      </p>

      <div className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
        <FormField label="PDGA number" value={profile.pdgaNumber} onChange={(value) => update("pdgaNumber", value)} onBlur={() => void importFromPdga(profile.pdgaNumber)} openHref={profile.pdgaNumber.replace(/\D/g, "") ? `https://www.pdga.com/player/${profile.pdgaNumber.replace(/\D/g, "")}` : ""} />
        {loadingPdga || pdgaMessage ? (
          <p className="text-sm text-muted">{pdgaMessage}</p>
        ) : (
          <p className="text-sm text-muted">
            Enter your PDGA number first. We'll fill in as much of the profile as we can.
          </p>
        )}
        <div className="flex items-center justify-between rounded-xl bg-inset px-4 py-3">
          <div>
            <p className="text-sm text-muted">Sponsorability</p>
            <p className="text-sm text-muted">Updates from rating, events, social reach, and profile details.</p>
          </div>
          <SponsorScoreBadge player={profile} size="lg" />
        </div>
        <FormField label="Name" value={profile.name} onChange={(value) => update("name", value)} />
        <FormField label="Hometown" value={profile.hometown} onChange={(value) => update("hometown", value)} />
        <FormField label="Photo URL" value={profile.photoUrl} onChange={() => undefined} readOnly />
        <PhotoPreview key={profile.photoUrl} url={profile.photoUrl} name={profile.name} />
        <label className="block text-sm">
          Bio
          <textarea
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
            rows={4}
            value={profile.bio}
            onChange={(event) => update("bio", event.target.value)}
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Rating"
            type="number"
            value={String(profile.rating)}
            onChange={(value) => update("rating", Number(value) || 0)}
          />
          <FormField
            label="Highest rating"
            type="number"
            value={String(profile.highestRating ?? "")}
            onChange={(value) => update("highestRating", Number(value) || 0)}
          />
          <label className="block text-sm">
            Division
            <select
              className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
              value={profile.division}
              onChange={(event) => update("division", event.target.value as Division)}
            >
              {DIVISIONS.map((division) => (
                <option key={division} value={division}>
                  {division}
                </option>
              ))}
            </select>
          </label>
          <FormField
            label="Tournaments this year"
            type="number"
            value={String(profile.tournamentsPlayedThisYear)}
            onChange={(value) => update("tournamentsPlayedThisYear", Number(value) || 0)}
          />
        </div>
        <FormField
          label="Contact email, optional"
          type="email"
          value={profile.contactEmail}
          onChange={(value) => update("contactEmail", value)}
        />
      </div>

      {pdgaLoaded ? (
        <>
      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-forest-dark">Upcoming tournaments</h2>
          {existing ? (
            <button
              type="button"
              className="text-sm font-semibold text-forest"
              onClick={() =>
                update("upcomingTournaments", [...profile.upcomingTournaments, emptyTournament()])
              }
            >
              Add event
            </button>
          ) : null}
        </div>
        {existing ? (
          <div className="mt-4 space-y-3">
            {profile.upcomingTournaments.map((event, index) => (
              <div key={index} className="grid gap-2 sm:grid-cols-3">
                <input
                  className="rounded-lg border border-line bg-inset px-3 py-2"
                  placeholder="Event name"
                  value={event.name}
                  onChange={(e) => updateTournament(index, "name", e.target.value)}
                />
                <input
                  className="rounded-lg border border-line bg-inset px-3 py-2"
                  type="date"
                  value={event.date}
                  onChange={(e) => updateTournament(index, "date", e.target.value)}
                />
                <input
                  className="rounded-lg border border-line bg-inset px-3 py-2"
                  placeholder="Location"
                  value={event.location}
                  onChange={(e) => updateTournament(index, "location", e.target.value)}
                />
              </div>
            ))}
          </div>
        ) : profile.upcomingTournaments.length ? (
          <ul className="mt-4 space-y-3">
            {profile.upcomingTournaments.map((event) => (
              <li key={`${event.name}-${event.date}`} className="rounded-xl bg-inset px-4 py-3">
                <p className="font-semibold">{event.name}</p>
                <p className="text-sm text-muted">
                  {formatDate(event.date)}
                  {event.location ? ` · ${event.location}` : ""}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted">Upcoming PDGA events will show up here after a PDGA lookup.</p>
        )}
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Past tournaments</h2>
        <PastTournamentList
          events={profile.pastTournaments ?? []}
          emptyLabel="Past PDGA results will show up here after a PDGA lookup."
        />
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Ratings history</h2>
        <RatingHistoryList
          entries={profile.ratingHistory ?? []}
          emptyLabel="PDGA ratings history will show up here after a PDGA lookup."
        />
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Accomplishments</h2>
        <div className="mt-3">
          <AccomplishmentList
            items={profile.accomplishments}
            emptyLabel="Accomplishments will show up here after a PDGA lookup."
          />
        </div>
      </section>
        </>
      ) : null}

      <section className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
        <h2 className="font-display text-2xl text-forest-dark">Socials</h2>
        <p className="text-sm text-muted">Add your social accounts. Follower counts are looked up from the links you enter.</p>
        <div className="space-y-4">
          {(Object.keys(EMPTY_SOCIALS) as Array<keyof typeof EMPTY_SOCIALS>).map((network) => (
            <SocialField
              key={network}
              network={network}
              value={profile.socials[network]}
              followers={network === "website" ? 0 : profile.socialFollowers?.[network] ?? 0}
              lookingUp={Boolean(lookingUpFollowers[network])}
              name={profile.name}
              onChange={(value) =>
                update("socials", { ...profile.socials, [network]: value })
              }
            />
          ))}
        </div>
        <fieldset>
          <legend className="text-sm">Sponsorship interests</legend>
          <div className="mt-2 flex flex-wrap gap-3">
            {SPONSORSHIP_INTERESTS.map((interest) => (
              <label key={interest} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={profile.sponsorshipInterests.includes(interest)}
                  onChange={() => toggleInterest(interest)}
                />
                {interestLabel(interest)}
              </label>
            ))}
          </div>
          {profile.sponsorshipInterests.includes("other") ? (
            <input
              aria-label="Other sponsorship interest"
              className="mt-3 w-full rounded-lg border border-line bg-inset px-3 py-2"
              value={profile.sponsorshipOther ?? ""}
              onChange={(event) => update("sponsorshipOther", event.target.value)}
              placeholder="What else are you looking for?"
            />
          ) : null}
        </fieldset>
      </section>

      <div className="mt-6 flex items-center justify-between rounded-2xl border border-line bg-card px-5 py-4">
        <div>
          <p className="text-sm text-muted">Sponsorability</p>
          <p className="text-sm text-muted">Updates from rating, events, social reach, and profile details.</p>
        </div>
        <SponsorScoreBadge player={profile} size="lg" />
      </div>

      {existing ? null : (
        <section className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
          <h2 className="font-display text-2xl text-forest-dark">Login password</h2>
          <p className="text-sm text-muted">Required. This password is how you log back in to edit your profile.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Password, required"
              type="password"
              value={password}
              onChange={setPassword}
              required
            />
            <FormField
              label="Confirm password, required"
              type="password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              required
            />
          </div>
        </section>
      )}

      {error ? <p className="mt-4 text-sm text-[#ff8f8f]">{error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="mt-6 rounded-full bg-neon px-5 py-3 font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk hover:bg-[#6bff92]"
      >
        {pending ? "Saving…" : existing ? "Save profile" : "Create profile and login"}
      </button>
    </form>
  );
}
