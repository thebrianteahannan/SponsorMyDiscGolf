"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FormField from "@/components/FormField";
import PastTournamentList from "@/components/PastTournamentList";
import RatingHistoryList from "@/components/RatingHistoryList";
import SocialField from "@/components/SocialField";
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
  EMPTY_FOLLOWERS,
  EMPTY_SOCIALS,
  SPONSORSHIP_INTERESTS,
  type Division,
  type PlayerProfile,
  type SocialLinks,
  type SponsorshipInterest,
  type Tournament,
} from "@/lib/types";
import { interestLabel } from "@/lib/format";
import { sponsorScore } from "@/lib/sponsorScore";
import { applyPdgaLookup, findPdgaSocialAlternative, findPdgaSocials, importPdgaProfile } from "@/lib/importPdga";
import { blankProfile, emptyTournament } from "@/lib/blankProfile";

export default function ProfileForm({ existing }: { existing?: PlayerProfile }) {
  useBrowserStorage();
  const router = useRouter();
  const [profile, setProfile] = useState<PlayerProfile>(existing ?? blankProfile());
  const [accomplishmentsText, setAccomplishmentsText] = useState(
    (existing?.accomplishments ?? []).join("\n"),
  );
  const [videosText, setVideosText] = useState((existing?.videoUrls ?? []).join("\n"));
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [findMessage, setFindMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [finding, setFinding] = useState(false);
  const [searchingNetwork, setSearchingNetwork] = useState<keyof SocialLinks | "">("");
  const [pdgaMessage, setPdgaMessage] = useState("");
  const [loadingPdga, setLoadingPdga] = useState(false);
  const lastPdgaLookup = useRef(existing?.pdgaNumber ?? "");
  const lastSocialLookup = useRef("");
  const skippedSocials = useRef<Partial<Record<keyof SocialLinks, string[]>>>({});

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
      if (!existing || !(existing.accomplishments ?? []).length) {
        setAccomplishmentsText((data.accomplishments ?? []).join("\n"));
      }
    } catch (error) {
      setPdgaMessage(error instanceof Error ? error.message : "Could not reach the PDGA scraper service.");
    } finally {
      setLoadingPdga(false);
    }
  }

  async function searchSocials() {
    const name = profile.name.trim();
    if (!name) return;

    const lookupKey = `${name}|${profile.hometown.trim()}|${profile.pdgaNumber.trim()}`;
    if (lookupKey === lastSocialLookup.current) return;
    lastSocialLookup.current = lookupKey;

    setFinding(true);
    setFindMessage("Looking for social profiles…");
    try {
      const data = await findPdgaSocials({
        name,
        hometown: profile.hometown,
        keywords: "",
        pdgaNumber: profile.pdgaNumber,
      });
      setProfile((current) => ({
        ...current,
        socials: {
          instagram: current.socials.instagram || data.socials?.instagram || "",
          youtube: current.socials.youtube || data.socials?.youtube || "",
          tiktok: current.socials.tiktok || data.socials?.tiktok || "",
          facebook: current.socials.facebook || data.socials?.facebook || "",
          website: current.socials.website || data.socials?.website || "",
        },
        socialFollowers: {
          instagram: current.socialFollowers?.instagram || data.socialFollowers?.instagram || 0,
          youtube: current.socialFollowers?.youtube || data.socialFollowers?.youtube || 0,
          tiktok: current.socialFollowers?.tiktok || data.socialFollowers?.tiktok || 0,
          facebook: current.socialFollowers?.facebook || data.socialFollowers?.facebook || 0,
        },
      }));
      setFindMessage(
        data.found?.length
          ? `Found ${data.found.join(", ")}. Check the links before saving.`
          : "No matching public profiles found. You can add socials yourself.",
      );
    } catch (error) {
      setFindMessage(error instanceof Error ? error.message : "Could not search for social profiles right now.");
    } finally {
      setFinding(false);
    }
  }

  async function searchOtherSocial(network: keyof SocialLinks) {
    const name = profile.name.trim();
    if (!name) {
      setFindMessage("Enter your name before searching for other options.");
      return;
    }

    const current = profile.socials[network].trim();
    const exclude = [...(skippedSocials.current[network] ?? []), current].filter(Boolean);
    skippedSocials.current[network] = exclude;

    setSearchingNetwork(network);
    setFindMessage(`Looking for other ${network} options…`);
    try {
      const data = await findPdgaSocialAlternative({
        name,
        hometown: profile.hometown,
        keywords: "",
        pdgaNumber: profile.pdgaNumber,
        network,
        exclude,
      });
      if (data.url) {
        setProfile((currentProfile) => ({
          ...currentProfile,
          socials: { ...currentProfile.socials, [network]: data.url ?? "" },
          socialFollowers: {
            ...(currentProfile.socialFollowers ?? EMPTY_FOLLOWERS),
            ...(network === "website" ? {} : { [network]: data.followers ?? 0 }),
          },
        }));
        setFindMessage(`Updated ${network} to another match. Check the link before saving.`);
      } else {
        setFindMessage(`No other verified ${network} matches found. You can paste a different link yourself.`);
      }
    } catch (error) {
      setFindMessage(error instanceof Error ? error.message : "Could not search for other social profiles right now.");
    } finally {
      setSearchingNetwork("");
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
    if (!profile.name.trim()) return;
    const timer = window.setTimeout(() => {
      void searchSocials();
    }, 800);
    return () => window.clearTimeout(timer);
  }, [profile.name, profile.hometown, profile.pdgaNumber]);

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
    if (!profile.name.trim() || !profile.hometown.trim() || !profile.contactEmail.trim()) {
      setError("Name, hometown, and contact email are required.");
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
    if (existing && emailTaken(profile.contactEmail, currentUser?.id)) {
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
      accomplishments: accomplishmentsText
        .split("\n")
        .map((item) => item.trim())
        .filter(Boolean),
      videoUrls: videosText
        .split("\n")
        .map((item) => item.trim())
        .filter(Boolean),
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
        <FormField
          label="PDGA number"
          value={profile.pdgaNumber}
          onChange={(value) => update("pdgaNumber", value)}
          onBlur={() => void importFromPdga(profile.pdgaNumber)}
        />
        {loadingPdga || pdgaMessage ? (
          <p className="text-sm text-muted">{pdgaMessage}</p>
        ) : (
          <p className="text-sm text-muted">
            Enter your PDGA number first. We'll fill in as much of the profile as we can.
          </p>
        )}
        <FormField label="Name" value={profile.name} onChange={(value) => update("name", value)} />
        <FormField label="Hometown" value={profile.hometown} onChange={(value) => update("hometown", value)} />
        <FormField label="Photo URL" value={profile.photoUrl} onChange={(value) => update("photoUrl", value)} />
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
          <p className="text-sm text-muted sm:col-span-2">
            Sponsor rating {sponsorScore(profile).total} · {sponsorScore(profile).label}. This uses rating, events, social reach, and profile details.
          </p>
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
          label="Contact email"
          type="email"
          value={profile.contactEmail}
          onChange={(value) => update("contactEmail", value)}
        />
        {existing ? null : (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Password"
              type="password"
              value={password}
              onChange={setPassword}
            />
            <FormField
              label="Confirm password"
              type="password"
              value={confirmPassword}
              onChange={setConfirmPassword}
            />
          </div>
        )}
      </div>

      <section className="mt-6 rounded-2xl border border-line bg-card p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl text-forest-dark">Upcoming tournaments</h2>
          <button
            type="button"
            className="text-sm font-semibold text-forest"
            onClick={() =>
              update("upcomingTournaments", [...profile.upcomingTournaments, emptyTournament()])
            }
          >
            Add event
          </button>
        </div>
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

      <section className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
        <label className="block text-sm">
          Accomplishments, one per line
          <textarea
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
            rows={4}
            value={accomplishmentsText}
            onChange={(event) => setAccomplishmentsText(event.target.value)}
          />
        </label>
        <label className="block text-sm">
          Video URLs, one per line
          <textarea
            className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
            rows={3}
            value={videosText}
            onChange={(event) => setVideosText(event.target.value)}
          />
        </label>
        <p className="text-sm text-muted">
          {finding
            ? "Looking for social profiles…"
            : findMessage || "Social accounts are searched automatically from your name or PDGA profile."}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(EMPTY_SOCIALS) as Array<keyof typeof EMPTY_SOCIALS>).map((network) => (
            <SocialField
              key={network}
              label={network}
              value={profile.socials[network]}
              onChange={(value) =>
                update("socials", { ...profile.socials, [network]: value })
              }
              onSearchOther={() => void searchOtherSocial(network)}
              searching={searchingNetwork === network}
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
        </fieldset>
      </section>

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
