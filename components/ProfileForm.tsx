"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FormField from "@/components/FormField";
import PastTournamentList from "@/components/PastTournamentList";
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
  type SponsorshipInterest,
  type Tournament,
} from "@/lib/types";
import { interestLabel } from "@/lib/format";
import { applyPdgaLookup, findPdgaSocials, importPdgaProfile } from "@/lib/importPdga";

const emptyTournament = (): Tournament => ({ name: "", date: "", location: "" });

function blankProfile(): PlayerProfile {
  return {
    id: "user-profile",
    slug: "",
    name: "",
    photoUrl: "",
    hometown: "",
    bio: "",
    pdgaNumber: "",
    rating: 850,
    division: "MA1",
    tournamentsPlayedThisYear: 0,
    upcomingTournaments: [emptyTournament()],
    pastTournaments: [],
    accomplishments: [],
    videoUrls: [],
    socials: { ...EMPTY_SOCIALS },
    sponsorshipInterests: [],
    contactEmail: "",
    featured: false,
    isUserProfile: true,
  };
}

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
  const [keywords, setKeywords] = useState("");
  const [error, setError] = useState("");
  const [findMessage, setFindMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [finding, setFinding] = useState(false);
  const [pdgaMessage, setPdgaMessage] = useState("");
  const [loadingPdga, setLoadingPdga] = useState(false);
  const lastPdgaLookup = useRef(existing?.pdgaNumber ?? "");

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
      if (data.name) {
        void fillSocialsFromPdga(data.name, data.hometown, pdgaNumber);
      }
    } catch (error) {
      setPdgaMessage(error instanceof Error ? error.message : "Could not reach the PDGA scraper service.");
    } finally {
      setLoadingPdga(false);
    }
  }

  async function fillSocialsFromPdga(name: string, hometown: string, pdgaNumber: string) {
    setFinding(true);
    setFindMessage("Looking for social profiles…");
    try {
      const data = await findPdgaSocials({ name, hometown, keywords, pdgaNumber });
      setProfile((current) => ({
        ...current,
        socials: {
          instagram: current.socials.instagram || data.socials?.instagram || "",
          youtube: current.socials.youtube || data.socials?.youtube || "",
          tiktok: current.socials.tiktok || data.socials?.tiktok || "",
          facebook: current.socials.facebook || data.socials?.facebook || "",
          website: current.socials.website || data.socials?.website || "",
        },
      }));
      setFindMessage(
        data.found?.length
          ? `Found ${data.found.join(", ")} from internet search. Check the links before saving.`
          : "No matching public profiles found. You can add socials yourself.",
      );
    } catch (error) {
      setFindMessage(error instanceof Error ? error.message : "Could not search for social profiles right now.");
    } finally {
      setFinding(false);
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

  function toggleInterest(interest: SponsorshipInterest) {
    setProfile((current) => {
      const selected = current.sponsorshipInterests.includes(interest)
        ? current.sponsorshipInterests.filter((item) => item !== interest)
        : [...current.sponsorshipInterests, interest];
      return { ...current, sponsorshipInterests: selected };
    });
  }

  async function handleFindSocials() {
    if (!profile.name.trim() && !keywords.trim()) {
      setFindMessage("Enter your name or a nickname before searching.");
      return;
    }

    setFinding(true);
    setFindMessage("");
    try {
      const response = await fetch("/api/find-socials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profile.name,
          hometown: profile.hometown,
          keywords,
          pdgaNumber: profile.pdgaNumber,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        socials?: PlayerProfile["socials"];
        found?: string[];
      };
      if (!response.ok || !data.socials) {
        setFindMessage(data.error ?? "Could not search for social profiles right now.");
        return;
      }

      setProfile((current) => ({
        ...current,
        socials: {
          instagram: data.socials?.instagram || current.socials.instagram,
          youtube: data.socials?.youtube || current.socials.youtube,
          tiktok: data.socials?.tiktok || current.socials.tiktok,
          facebook: data.socials?.facebook || current.socials.facebook,
          website: data.socials?.website || current.socials.website,
        },
      }));

      if (!data.found?.length) {
        setFindMessage("No matching public profiles found. Try a nickname, handle, or PDGA number.");
        return;
      }

      setFindMessage(`Found ${data.found.join(", ")} from internet search. Check the links before saving.`);
    } catch {
      setFindMessage("Could not search for social profiles right now.");
    } finally {
      setFinding(false);
    }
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
        <div className="rounded-xl border border-line bg-inset p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block flex-1 text-sm">
              Nickname or keywords, optional
              <input
                className="mt-1 w-full rounded-lg border border-line bg-card px-3 py-2"
                value={keywords}
                onChange={(event) => setKeywords(event.target.value)}
                placeholder="Handle, nickname, or team name"
              />
            </label>
            <button
              type="button"
              onClick={handleFindSocials}
              disabled={finding}
              className="rounded-full border border-neon px-4 py-2 font-sport text-sm font-bold uppercase tracking-[0.12em] text-neon hover:bg-neon/10"
            >
              {finding ? "Finding…" : "Find socials"}
            </button>
          </div>
          {findMessage ? <p className="mt-3 text-sm text-muted">{findMessage}</p> : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {(Object.keys(EMPTY_SOCIALS) as Array<keyof typeof EMPTY_SOCIALS>).map((network) => (
            <FormField
              key={network}
              label={network}
              value={profile.socials[network]}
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
