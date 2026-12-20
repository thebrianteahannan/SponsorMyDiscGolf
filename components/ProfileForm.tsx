"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import DiscLoader from "@/components/DiscLoader";
import FormField from "@/components/FormField";
import PdgaResultSections, { addEmptyTournament } from "@/components/PdgaResultSections";
import PhotoPreview from "@/components/PhotoPreview";
import SocialDiscovery, { type SocialSuggestion } from "@/components/SocialDiscovery";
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
  SPONSORSHIP_INTERESTS,
  type Division,
  type PlayerProfile,
  type SocialLinks,
  type SponsorshipInterest,
  type Tournament,
} from "@/lib/types";
import { interestLabel } from "@/lib/format";
import { applyPdgaLookup, findPdgaSocials, importPdgaProfile } from "@/lib/importPdga";
import { blankProfile } from "@/lib/blankProfile";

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
  const lastSocialSearch = useRef("");
  const [searchingSocials, setSearchingSocials] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const [searchSource, setSearchSource] = useState("");
  const [searchSeen, setSearchSeen] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<SocialSuggestion[]>([]);
  const [askForAliases, setAskForAliases] = useState(false);
  const lookupFailed = !loadingPdga && Boolean(pdgaMessage) && !pdgaLoaded;
  const showDetails = Boolean(existing) || pdgaLoaded || lookupFailed;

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
    if (!existing) setProfile((current) => ({ ...current, photoUrl: "" }));
    try {
      const data = await importPdgaProfile(
        pdgaNumber,
        setPdgaMessage,
        () => lastPdgaLookup.current === pdgaNumber,
      );
      if (!data) return;
      setProfile((current) => applyPdgaLookup({ ...current, pdgaNumber }, data, !existing));
      setPdgaLoaded(true);
      void discoverSocials(data.name, data.hometown, pdgaNumber, [], !data.contactEmail?.trim());
    } catch (error) {
      setPdgaMessage(error instanceof Error ? error.message : "Could not reach the PDGA scraper service.");
    } finally {
      setLoadingPdga(false);
    }
  }

  function missingSocials(
    socials: SocialLinks,
    found: SocialSuggestion[],
  ) {
    return (["facebook", "instagram", "youtube"] as const).some(
      (network) => !socials[network]?.trim() && !found.some((item) => item.network === network),
    );
  }

  async function discoverSocials(
    name: string,
    hometown: string,
    pdgaNumber: string,
    aliases: string[] = [],
    needEmail = !profile.contactEmail.trim(),
  ) {
    if (!name.trim()) return;
    const token = `${pdgaNumber}:${name}:${aliases.join(",")}`;
    lastSocialSearch.current = token;
    setSearchingSocials(true);
    setAskForAliases(false);
    setSearchMessage("Starting the social search…");
    setSearchSource("");
    setSearchSeen([]);
    if (!aliases.length) setSuggestions([]);
    try {
      const data = await findPdgaSocials({ name, hometown, pdgaNumber, aliases, needEmail }, (progress) => {
        if (lastSocialSearch.current !== token) return;
        setSearchMessage(progress.message);
        setSearchSource(progress.source);
        setSearchSeen((current) => (current.includes(progress.source) ? current : [...current, progress.source]));
      });
      if (lastSocialSearch.current !== token) return;
      setProfile((current) => {
        setSuggestions((existingSuggestions) => {
          const incoming = (data.candidates ?? []).filter((item) => !current.socials[item.network]?.trim());
          const next = aliases.length
            ? [
                ...existingSuggestions.filter((item) => !incoming.some((candidate) => candidate.network === item.network)),
                ...incoming,
              ]
            : incoming;
          setAskForAliases(missingSocials(current.socials, next));
          return next;
        });
        if (current.contactEmail.trim() || !data.contactEmail) return current;
        return { ...current, contactEmail: data.contactEmail };
      });
    } catch {
      if (lastSocialSearch.current !== token) return;
      if (!aliases.length) setSuggestions([]);
      setAskForAliases(true);
    } finally {
      if (lastSocialSearch.current === token) setSearchingSocials(false);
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

  useEffect(() => {
    if (!existing?.pdgaNumber || !existing.name) return;
    if (existing.socials.facebook && existing.socials.instagram && existing.socials.youtube) return;
    void discoverSocials(existing.name, existing.hometown, existing.pdgaNumber);
  }, [existing]);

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
    if (!profile.contactEmail.trim() || !profile.contactEmail.includes("@")) {
      setError("Enter a required contact email.");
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
    if (emailTaken(profile.contactEmail, currentUser?.id)) {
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
        {loadingPdga ? (
          <DiscLoader message={pdgaMessage} />
        ) : pdgaMessage ? (
          <p className="text-sm text-muted">{pdgaMessage}</p>
        ) : (
          <p className="text-sm text-muted">
            Enter your PDGA number first. We'll fill in as much of the profile as we can.
          </p>
        )}
        {showDetails ? (
          <>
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
          </>
        ) : null}
      </div>

      {showDetails && pdgaLoaded ? (
        <PdgaResultSections
          profile={profile}
          existing={Boolean(existing)}
          onAddEvent={() => update("upcomingTournaments", addEmptyTournament(profile))}
          onTournamentChange={updateTournament}
        />
      ) : null}

      {showDetails ? (
        <>
          <section className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
            <h2 className="font-display text-2xl text-forest-dark">Socials</h2>
            <SocialDiscovery
              socials={profile.socials}
              followers={profile.socialFollowers ?? {}}
              lookingUp={lookingUpFollowers}
              name={profile.name}
          searching={searchingSocials}
          searchMessage={searchMessage}
          searchSource={searchSource}
          searchSeen={searchSeen}
          needEmail={!profile.contactEmail.trim()}
          suggestions={suggestions}
              askForAliases={askForAliases}
              onChange={(network, value) => {
                update("socials", { ...profile.socials, [network]: value });
                setSuggestions((current) => current.filter((item) => item.network !== network));
              }}
              onAccept={(suggestion) => {
                update("socials", { ...profile.socials, [suggestion.network]: suggestion.url });
                setSuggestions((current) => current.filter((item) => item.network !== suggestion.network));
              }}
              onReject={(network) => setSuggestions((current) => current.filter((item) => item.network !== network))}
              onSearchAliases={(aliases) =>
                void discoverSocials(
              profile.name,
              profile.hometown,
              profile.pdgaNumber,
              aliases,
              !profile.contactEmail.trim(),
            )
              }
              onSkipAliases={() => setAskForAliases(false)}
            />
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

          <section className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
            <h2 className="font-display text-2xl text-forest-dark">
              {existing ? "Contact email" : "Login"}
            </h2>
            <p className="text-sm text-muted">
              {existing
                ? "Required. Sponsors and your login use this email."
                : "Required. This email and password are how you log back in to edit your profile."}
            </p>
            <FormField
              label="Contact email, required"
              type="email"
              value={profile.contactEmail}
              onChange={(value) => update("contactEmail", value)}
              required
            />
            {existing ? null : (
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
            )}
          </section>

          {error ? <p className="mt-4 text-sm text-[#ff8f8f]">{error}</p> : null}
          <button
            type="submit"
            disabled={pending}
            className="mt-6 rounded-full bg-neon px-5 py-3 font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk hover:bg-[#6bff92]"
          >
            {pending ? "Saving…" : existing ? "Save profile" : "Create profile and login"}
          </button>
        </>
      ) : null}
    </form>
  );
}
