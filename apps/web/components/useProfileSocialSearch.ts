"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { SocialSuggestion } from "@/components/SocialDiscovery";
import { findPdgaSocials } from "@/lib/importPdga";
import type { PlayerProfile, SocialLinks } from "@/lib/types";

const SEARCHABLE_NETWORKS = ["facebook", "instagram", "youtube", "tiktok"] as const;
type SearchableNetwork = (typeof SEARCHABLE_NETWORKS)[number];

function missingSocials(socials: SocialLinks, found: SocialSuggestion[], networks: SearchableNetwork[]) {
  return networks.some(
    (network) => !socials[network]?.trim() && !found.some((item) => item.network === network),
  );
}

export function useProfileSocialSearch(
  profile: PlayerProfile,
  setProfile: Dispatch<SetStateAction<PlayerProfile>>,
  existing?: PlayerProfile,
) {
  const lastSocialSearch = useRef("");
  const autoFilledSocials = useRef<Partial<Record<SocialSuggestion["network"], string>>>({});
  const rejectedSocials = useRef(new Set<SocialSuggestion["network"]>());
  const [searchingSocials, setSearchingSocials] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const [searchSource, setSearchSource] = useState("");
  const [searchSeen, setSearchSeen] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<SocialSuggestion[]>([]);
  const [suggestedEmail, setSuggestedEmail] = useState("");
  const [askForAliases, setAskForAliases] = useState(false);
  const [askForSocials, setAskForSocials] = useState(false);
  const [selectedNetworks, setSelectedNetworks] = useState<SearchableNetwork[]>([]);
  const rejectedEmail = useRef(false);
  const selectedNetworksRef = useRef<SearchableNetwork[]>([]);

  async function discoverSocials(
    name: string,
    hometown: string,
    pdgaNumber: string,
    aliases: string[] = [],
    needEmail = !profile.contactEmail.trim(),
    keepExisting = false,
  ) {
    if (!name.trim()) return;
    const networks = selectedNetworksRef.current;
    if (!networks.length) return;
    const token = `${pdgaNumber}:${name}:${aliases.join(",")}:${networks.join(",")}`;
    lastSocialSearch.current = token;
    setSearchingSocials(true);
    setAskForAliases(false);
    setAskForSocials(false);
    setSearchMessage("Searching for social accounts...");
    setSearchSource("");
    setSearchSeen([]);
    if (!keepExisting) {
      setSuggestions([]);
      setSuggestedEmail("");
      rejectedEmail.current = false;
      autoFilledSocials.current = {};
      rejectedSocials.current = new Set();
    }
    const suggestEmail = (email?: string) => {
      const next = email?.trim() ?? "";
      if (!next || rejectedEmail.current) return;
      setSuggestedEmail(next);
    };
    const applyFound = (candidate: SocialSuggestion, contactEmail?: string) => {
      if (rejectedSocials.current.has(candidate.network)) return;
      setSuggestions((current) => [...current.filter((item) => item.network !== candidate.network), candidate]);
      if (contactEmail) suggestEmail(contactEmail);
      setProfile((current) => {
        const existingUrl = current.socials[candidate.network]?.trim() ?? "";
        const autoUrl = autoFilledSocials.current[candidate.network] ?? "";
        const canFill = keepExisting ? !existingUrl : !existingUrl || existingUrl === autoUrl;
        if (canFill) autoFilledSocials.current[candidate.network] = candidate.url;
        return {
          ...current,
          photoUrl: current.photoUrl || candidate.photoUrl || "",
          socials: canFill ? { ...current.socials, [candidate.network]: candidate.url } : current.socials,
          socialFollowers:
            canFill && candidate.network !== "website"
              ? {
                  ...(current.socialFollowers ?? { instagram: 0, youtube: 0, tiktok: 0, facebook: 0 }),
                  [candidate.network]:
                    candidate.followers ||
                    (current.socials[candidate.network] === candidate.url
                      ? current.socialFollowers?.[candidate.network] ?? 0
                      : 0),
                }
              : current.socialFollowers,
        };
      });
    };
    try {
      const data = await findPdgaSocials({ name, hometown, pdgaNumber, aliases, needEmail, networks }, (progress) => {
        if (lastSocialSearch.current !== token) return;
        if (progress.message !== "Found a public email") {
          setSearchMessage(progress.message);
          setSearchSource(progress.source);
          setSearchSeen((current) => (current.includes(progress.source) ? current : [...current, progress.source]));
        }
        if (progress.candidate) applyFound(progress.candidate, progress.contactEmail);
        else if (progress.contactEmail) suggestEmail(progress.contactEmail);
      });
      if (lastSocialSearch.current !== token) return;
      for (const candidate of data.candidates ?? []) applyFound(candidate, data.contactEmail);
      if (data.contactEmail) suggestEmail(data.contactEmail);
      setProfile((current) => {
        setSuggestions((existingSuggestions) => {
          const next = existingSuggestions.filter(
            (item) => current.socials[item.network] === item.url || !current.socials[item.network]?.trim(),
          );
          setAskForAliases(missingSocials(current.socials, next, networks));
          return keepExisting ? existingSuggestions : next;
        });
        return current;
      });
    } catch {
      if (lastSocialSearch.current !== token) return;
      setAskForAliases(true);
    } finally {
      if (lastSocialSearch.current === token) setSearchingSocials(false);
    }
  }

  useEffect(() => {
    if (!existing?.pdgaNumber || !existing.name) return;
    if (existing.socials.facebook && existing.socials.instagram && existing.socials.youtube && existing.socials.tiktok) {
      return;
    }
    setAskForSocials(true);
  }, [existing]);

  return {
    searchingSocials,
    searchMessage,
    searchSource,
    searchSeen,
    suggestions,
    suggestedEmail,
    askForAliases,
    askForSocials,
    selectedNetworks,
    discoverSocials,
    promptForSocials: () => setAskForSocials(true),
    toggleNetwork: (network: SearchableNetwork) => {
      setSelectedNetworks((current) => {
        const next = current.includes(network) ? current.filter((item) => item !== network) : [...current, network];
        selectedNetworksRef.current = next;
        return next;
      });
    },
    suggestEmail: (email: string) => {
      const next = email.trim();
      if (!next || rejectedEmail.current) return;
      setSuggestedEmail(next);
    },
    acceptSuggestedEmail: () => {
      if (!suggestedEmail) return;
      setProfile((current) => ({ ...current, contactEmail: suggestedEmail }));
      setSuggestedEmail("");
    },
    rejectSuggestedEmail: () => {
      rejectedEmail.current = true;
      setSuggestedEmail("");
    },
    clearSuggestedEmail: () => setSuggestedEmail(""),
    changeSocial: (network: keyof SocialLinks, value: string) => {
      if (network !== "website") {
        delete autoFilledSocials.current[network];
        rejectedSocials.current.add(network);
      }
      setProfile((current) => ({
        ...current,
        socials: { ...current.socials, [network]: value },
        socialFollowers:
          network === "website"
            ? current.socialFollowers
            : {
                ...(current.socialFollowers ?? { instagram: 0, youtube: 0, tiktok: 0, facebook: 0 }),
                [network]: 0,
              },
      }));
      setSuggestions((current) => current.filter((item) => item.network !== network));
    },
    acceptSocial: (suggestion: SocialSuggestion) => {
      delete autoFilledSocials.current[suggestion.network];
      rejectedSocials.current.delete(suggestion.network);
      setProfile((current) => ({
        ...current,
        socials: { ...current.socials, [suggestion.network]: suggestion.url },
        socialFollowers:
          suggestion.network === "website"
            ? current.socialFollowers
            : {
                ...(current.socialFollowers ?? { instagram: 0, youtube: 0, tiktok: 0, facebook: 0 }),
                [suggestion.network]: suggestion.followers || current.socialFollowers?.[suggestion.network] || 0,
              },
      }));
      setSuggestions((current) => current.filter((item) => item.network !== suggestion.network));
    },
    rejectSocial: (network: SocialSuggestion["network"]) => {
      const suggestion = suggestions.find((item) => item.network === network);
      rejectedSocials.current.add(network);
      delete autoFilledSocials.current[network];
      if (suggestion) {
        setProfile((current) =>
          current.socials[network] === suggestion.url
            ? { ...current, socials: { ...current.socials, [network]: "" } }
            : current,
        );
      }
      setSuggestions((current) => current.filter((item) => item.network !== network));
    },
    skipAliases: () => setAskForAliases(false),
    offerSavedSocials: (saved: PlayerProfile) => {
      const networks = ["facebook", "instagram", "youtube", "tiktok"] as const;
      const next = networks.flatMap((network) => {
        const raw = saved.socials[network]?.trim() ?? "";
        if (!raw) return [];
        let url = raw;
        try {
          const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
          parsed.pathname = parsed.pathname.toLowerCase();
          url = parsed.toString().replace(/\/$/, "");
        } catch {
          url = raw.toLowerCase();
        }
        return [
          {
            network,
            url,
            followers: saved.socialFollowers?.[network] ?? 0,
            photoUrl: "",
            reason: "Loaded from the saved profile",
          },
        ];
      });
      setSuggestions(next);
      setAskForSocials(false);
      setAskForAliases(false);
    },
  };
}
