"use client";

import { FormEvent, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import DiscLoader from "@/components/DiscLoader";
import { RETURN_GAME, returnsToGame } from "@/components/game/gameReturn";
import FavoriteBrandsField from "@/components/FavoriteBrandsField";
import FormField from "@/components/FormField";
import LocationPicker from "@/components/LocationPicker";
import { locationRegion } from "@/lib/regions";
import PdgaNumberField from "@/components/PdgaNumberField";
import PdgaResultSections, { addEmptyTournament, PdgaStatsCard } from "@/components/PdgaResultSections";
import RegistrationOptions, { readRegistrationOptions } from "@/components/RegistrationOptions";
import ProfilePhotoField from "@/components/ProfilePhotoField";
import { safePlayerPhoto } from "@/lib/playerPhoto";
import ProfileVisibility from "@/components/ProfileVisibility";
import SocialDiscovery from "@/components/SocialDiscovery";
import SponsorRatingCard from "@/components/SponsorRatingCard";
import SponsorNameFields from "@/components/SponsorNameFields";
import { useBrowserStorage } from "@/components/useBrowserStorage";
import { useProfileSocialSearch } from "@/components/useProfileSocialSearch";
import { ProfileSaveStatus, useProfileAutosave } from "@/components/useProfileAutosave";
import { emailTaken, registerUser, uniqueSlug } from "@/lib/storage";
import {
  type PlayerProfile,
  type SocialLinks,
  type SponsorshipInterest,
  type Tournament,
} from "@/lib/types";
import { interestLabel } from "@/lib/format";
import { normalizePaymentMethods } from "@/lib/payments";
import { applyPdgaLookup, importPdgaProfile } from "@/lib/importPdga";
import { isPlausibleEmail } from "@/lib/publicEmail";
import {
  blankProfile,
  normalizeSponsorshipInterests,
  sponsorshipInterestsFor,
} from "@/lib/blankProfile";
export default function ProfileForm({ existing, afterRegistered }: { existing?: PlayerProfile; afterRegistered?: ReactNode }) {
  useBrowserStorage();
  const router = useRouter();
  const [profile, setProfile] = useState<PlayerProfile>(() => {
    const base = existing ?? blankProfile();
    return {
      ...base,
      photoUrl: safePlayerPhoto({ ...base, userId: existing?.id }),
      hasProfile: Boolean(existing?.hasProfile),
      paymentMethods: normalizePaymentMethods(base.paymentMethods),
      sponsorshipInterests: normalizeSponsorshipInterests(base.sponsorshipInterests, base.division),
    };
  });
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [lookingUpFollowers, setLookingUpFollowers] = useState<Partial<Record<keyof SocialLinks, boolean>>>({});
  const [pdgaMessage, setPdgaMessage] = useState("");
  const [loadingPdga, setLoadingPdga] = useState(false);
  const [pdgaLoaded, setPdgaLoaded] = useState(Boolean(existing));
  const lastPdgaLookup = useRef(existing?.pdgaNumber?.replace(/\D/g, "") ?? "");
  const currentPdgaNumber = useRef(existing?.pdgaNumber?.replace(/\D/g, "") ?? "");
  const lastFollowerLookup = useRef<Partial<Record<keyof SocialLinks, string>>>({});
  const lookupFailed = !loadingPdga && Boolean(pdgaMessage) && !pdgaLoaded;
  const showDetails = Boolean(existing) || pdgaLoaded || lookupFailed;
  const socialSearch = useProfileSocialSearch(profile, setProfile, existing);
  const autosave = useProfileAutosave(profile, existing, pdgaLoaded && !loadingPdga);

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
    const started = Date.now();
    if (!existing) setProfile((current) => ({ ...current, photoUrl: "", photoChoice: null }));
    try {
      const data = await importPdgaProfile(
        pdgaNumber,
        setPdgaMessage,
        () => currentPdgaNumber.current === pdgaNumber,
      );
      if (!data) return;
      const wait = 1800 - (Date.now() - started);
      if (wait > 0) await new Promise((resolve) => window.setTimeout(resolve, wait));
      setProfile((current) => applyPdgaLookup({ ...current, pdgaNumber }, data, !existing));
      if (!existing) {
        socialSearch.offerSavedSocials({
          ...profile,
          pdgaNumber,
          socials: {
            facebook: data.socials?.facebook ?? "",
            instagram: data.socials?.instagram ?? "",
            youtube: data.socials?.youtube ?? "",
            tiktok: data.socials?.tiktok ?? "",
            website: data.socials?.website ?? "",
          },
          socialFollowers: data.socialFollowers,
        });
      }
      setPdgaLoaded(true);
      if (data.contactEmail && isPlausibleEmail(data.contactEmail, data.name)) {
        socialSearch.suggestEmail(data.contactEmail);
      }
      if (existing) socialSearch.promptForSocials();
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
        socialFollowers: {
          ...(current.socialFollowers ?? { instagram: 0, youtube: 0, tiktok: 0, facebook: 0 }),
          [network]: data.followers || current.socialFollowers?.[network] || 0,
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
    currentPdgaNumber.current = pdgaNumber;
    if (pdgaNumber !== lastPdgaLookup.current) setPdgaLoaded(false);
    if (pdgaNumber.length < 3) return;
    const timer = window.setTimeout(() => {
      void importFromPdga(pdgaNumber);
    }, 2400);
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
    setProfile((current) => {
      const allowed = sponsorshipInterestsFor(current.division);
      const next = current.sponsorshipInterests.filter((interest) => allowed.includes(interest));
      if (next.join() === current.sponsorshipInterests.join()) return current;
      return { ...current, sponsorshipInterests: next };
    });
  }, [profile.division]);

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
    if (existing) {
      void autosave.flush();
      return;
    }
    if (!profile.name.trim() || !profile.hometown.trim()) {
      setError("Name and hometown are required.");
      return;
    }
    if (!profile.contactEmail.trim() || !profile.contactEmail.includes("@")) {
      setError("Enter a required contact email.");
      return;
    }

    const registrationOptions = readRegistrationOptions(event.currentTarget as HTMLFormElement);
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

    if (!existing && (await emailTaken(profile.contactEmail))) {
      setError("An account with that email already exists.");
      return;
    }

    const slug = await uniqueSlug(profile.name);
    const nextProfile: PlayerProfile = {
      ...profile,
      id: "",
      slug,
      name: profile.name.trim(),
      hometown: profile.hometown.trim(),
      contactEmail: profile.contactEmail.trim().toLowerCase(),
      upcomingTournaments: profile.upcomingTournaments.filter(
        (item) => item.name.trim() && item.date && item.location.trim(),
      ),
      pastTournaments: (profile.pastTournaments ?? []).filter((item) => item.name.trim() && item.date),
      accomplishments: profile.accomplishments,
      sponsorshipInterests: normalizeSponsorshipInterests(profile.sponsorshipInterests, profile.division),
      sponsorshipOther: "",
      paymentMethods: normalizePaymentMethods(profile.paymentMethods),
      isUserProfile: true,
    };

    setPending(true);
    try {
      const user = await registerUser(nextProfile.contactEmail, password, nextProfile, registrationOptions);
      if (returnsToGame() && !registrationOptions.recovery) window.location.assign(RETURN_GAME);
      else router.push(registrationOptions.recovery || !user.profile.hasProfile ? "/profile" : `/players/${user.profile.slug || slug}`);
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
          ? "This is the page sponsors will use to decide whether to reach out. Your changes save automatically."
          : "Creating a profile also creates your login. Once you're in, you can see how to improve your sponsor rating, then edit your profile and read messages."}
      </p>

      <div data-profile-section="Basic information" className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
        <ProfileVisibility checked={Boolean(profile.hasProfile)} onChange={(checked) => update("hasProfile", checked)} autosave={Boolean(existing)} />
        <PdgaNumberField
          locked={Boolean(existing)}
          value={profile.pdgaNumber}
          pdgaLoaded={pdgaLoaded}
          onChange={(value) => update("pdgaNumber", value)}
          onBlur={() => void importFromPdga(profile.pdgaNumber)}
          onPick={(pdgaNumber) => void importFromPdga(pdgaNumber)}
        />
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
            <FormField label="Name" value={profile.name} onChange={(value) => update("name", value)} />
            <LocationPicker label="Hometown" value={profile.hometown} region={profile.region} onChange={(hometown, region) => setProfile((current) => ({ ...current, hometown, region: region === locationRegion(hometown)?.id ? "" : region }))} />
            <ProfilePhotoField profile={profile} setProfile={setProfile} />
            <label className="block text-sm">
              Bio
              <textarea
                className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
                rows={4}
                value={profile.bio}
                onChange={(event) => update("bio", event.target.value)}
              />
            </label>
          </>
        ) : null}
      </div>

      {showDetails ? <PdgaStatsCard profile={profile} /> : null}

      {showDetails ? (
        <section className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
          <h2 className="font-display text-2xl text-forest-dark">Already sponsored</h2>
          <p className="text-sm text-muted">
            Check anything a sponsor already provides. Sponsors can see what is still open.
          </p>
          <fieldset>
            <legend className="text-sm">Already sponsored items</legend>
            <div className="mt-2 flex flex-wrap gap-3">
              {sponsorshipInterestsFor(profile.division).map((interest) => (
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
          <SponsorNameFields profile={profile} update={update} />
        </section>
      ) : null}

      {showDetails ? (
        <FavoriteBrandsField profile={profile} setProfile={setProfile} />
      ) : null}

      {showDetails && pdgaLoaded ? (
        <PdgaResultSections
          profile={profile}
          existing={Boolean(existing)}
          onAddEvent={() => update("upcomingTournaments", addEmptyTournament(profile))}
          onTournamentChange={updateTournament}
          onWorldsInterestChange={(checked) => update("interestedInWorlds", checked)}
          afterUpcoming={afterRegistered}
        />
      ) : null}

      {showDetails ? (
        <>
          <div className="mt-6">
            <SponsorRatingCard player={profile} socialHint />
          </div>
          <section className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
            <h2 className="font-display text-2xl text-forest-dark">Socials</h2>
            <SocialDiscovery
              socials={profile.socials}
              followers={profile.socialFollowers ?? {}}
              lookingUp={lookingUpFollowers}
              name={profile.name}
              searching={socialSearch.searchingSocials}
              searchMessage={socialSearch.searchMessage}
              searchSource={socialSearch.searchSource}
              searchSeen={socialSearch.searchSeen}
              needEmail={!profile.contactEmail.trim()}
              suggestions={socialSearch.suggestions}
              askForAliases={socialSearch.askForAliases}
              askForSocials={socialSearch.askForSocials}
              selectedNetworks={socialSearch.selectedNetworks}
              onToggleNetwork={socialSearch.toggleNetwork}
              onSearchSelected={(aliases) =>
                void socialSearch.discoverSocials(
                  profile.name,
                  profile.hometown,
                  profile.pdgaNumber,
                  aliases,
                  !profile.contactEmail.trim(),
                )
              }
              onChange={socialSearch.changeSocial}
              onAccept={socialSearch.acceptSocial}
              onReject={socialSearch.rejectSocial}
              onSearchAliases={(aliases) =>
                void socialSearch.discoverSocials(
                  profile.name,
                  profile.hometown,
                  profile.pdgaNumber,
                  aliases,
                  !profile.contactEmail.trim(),
                  true,
                )
              }
              onSkipAliases={socialSearch.skipAliases}
            />
          </section>

          <div className="mt-6">
            <SponsorRatingCard player={profile} />
          </div>

          <section className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
            <h2 className="font-display text-2xl text-forest-dark">{existing ? "Contact email" : "Login"}</h2>
            <p className="text-sm text-muted">
              {existing
                ? "Sponsors use this email. Change it securely in Account security."
                : "Required. This email and password are how you log back in to edit your profile."}
            </p>
            <FormField
              label="Contact email, required"
              type="email"
              value={profile.contactEmail}
              onChange={(value) => {
                socialSearch.clearSuggestedEmail();
                update("contactEmail", value);
              }}
              required
              readOnly={Boolean(existing)}
            />
            {socialSearch.suggestedEmail && !profile.contactEmail.trim() ? (
              <div className="rounded-xl bg-inset px-3 py-2">
                <p className="text-sm">
                  Suggested email: <span className="font-semibold text-forest">{socialSearch.suggestedEmail}</span>
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
                    onClick={socialSearch.acceptSuggestedEmail}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-muted"
                    onClick={socialSearch.rejectSuggestedEmail}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ) : null}
            {existing ? null : <RegistrationOptions division={profile.division} />}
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
          {existing ? null : (
            <button
              type="submit"
              disabled={pending}
              className="mt-6 rounded-full bg-neon px-5 py-3 font-sport text-sm font-bold uppercase tracking-[0.12em] text-desk hover:bg-[#6bff92]"
            >
              {pending ? "Saving…" : "Create account"}
            </button>
          )}
        </>
      ) : null}
      {existing ? <ProfileSaveStatus status={autosave.status} retry={() => void autosave.flush()} /> : null}
    </form>
  );
}
