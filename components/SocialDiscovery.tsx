"use client";

import { useEffect, useRef, useState } from "react";
import SocialField, { SocialIcon } from "@/components/SocialField";
import SocialLoader from "@/components/SocialLoader";
import { EMPTY_SOCIALS, type SocialLinks } from "@/lib/types";

export type SocialSuggestion = {
  network: "facebook" | "instagram" | "youtube" | "tiktok" | "website";
  url: string;
  followers: number;
  photoUrl: string;
  reason: string;
};

export default function SocialDiscovery({
  socials,
  followers,
  lookingUp,
  name,
  searching,
  searchMessage,
  searchSource,
  searchSeen,
  needEmail,
  suggestions,
  askForAliases,
  askForSocials,
  selectedNetworks,
  onChange,
  onAccept,
  onReject,
  onSearchAliases,
  onSkipAliases,
  onToggleNetwork,
  onSearchSelected,
}: {
  socials: SocialLinks;
  followers: Partial<Record<keyof SocialLinks, number>>;
  lookingUp: Partial<Record<keyof SocialLinks, boolean>>;
  name: string;
  searching: boolean;
  searchMessage: string;
  searchSource: string;
  searchSeen: string[];
  needEmail: boolean;
  suggestions: SocialSuggestion[];
  askForAliases: boolean;
  askForSocials: boolean;
  selectedNetworks: Array<"facebook" | "instagram" | "youtube" | "tiktok">;
  onChange: (network: keyof SocialLinks, value: string) => void;
  onAccept: (suggestion: SocialSuggestion) => void;
  onReject: (network: SocialSuggestion["network"]) => void;
  onSearchAliases: (aliases: string[]) => void;
  onSkipAliases: () => void;
  onToggleNetwork: (network: "facebook" | "instagram" | "youtube" | "tiktok") => void;
  onSearchSelected: (aliases: string[]) => void;
}) {
  const [aliasFields, setAliasFields] = useState([""]);
  const aliasPause = useRef<number | null>(null);

  function enteredAliases() {
    return aliasFields.map((alias) => alias.trim()).filter(Boolean);
  }

  function finishAlias(index: number) {
    setAliasFields((current) => {
      const next = current.map((item, itemIndex) => (itemIndex === index ? item.trim() : item));
      if (next[index] && index === next.length - 1) return [...next, ""];
      while (next.length > 1 && !next.at(-1)?.trim() && !next.at(-2)?.trim()) next.pop();
      return next;
    });
  }

  function setAliasValue(index: number, value: string) {
    setAliasFields((current) => current.map((item, itemIndex) => (itemIndex === index ? value : item)));
    if (aliasPause.current) window.clearTimeout(aliasPause.current);
    aliasPause.current = window.setTimeout(() => finishAlias(index), 800);
  }

  useEffect(() => {
    return () => {
      if (aliasPause.current) window.clearTimeout(aliasPause.current);
    };
  }, []);

  function submitAliases() {
    const aliases = enteredAliases();
    if (!aliases.length) return;
    onSearchAliases(aliases);
  }

  return (
    <div className="space-y-4">
      {searching ? (
        <SocialLoader
          message={searchMessage}
          source={searchSource}
          seen={searchSeen}
          needEmail={needEmail}
          networks={selectedNetworks}
        />
      ) : askForSocials ? (
        <div className="space-y-3 rounded-xl bg-inset px-3 py-3">
          <p className="text-sm">Do you have any social accounts? Select the ones you want us to search.</p>
          <div className="flex flex-wrap gap-2">
            {(["facebook", "instagram", "youtube", "tiktok"] as const).map((network) => {
              const selected = selectedNetworks.includes(network);
              return (
                <button
                  key={network}
                  type="button"
                  aria-pressed={selected}
                  aria-label={network}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                    selected ? "border-neon text-neon" : "border-line text-muted"
                  }`}
                  onClick={() => onToggleNetwork(network)}
                >
                  <SocialIcon network={network} />
                  {network}
                </button>
              );
            })}
          </div>
          <div className="space-y-2">
            <p className="text-sm text-muted">Nicknames, aliases, or usernames</p>
            {aliasFields.map((alias, index) => (
              <input
                key={index}
                className="w-full rounded-lg border border-line bg-card px-3 py-2 text-sm"
                value={alias}
                onChange={(event) => setAliasValue(index, event.target.value)}
                onBlur={() => finishAlias(index)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    finishAlias(index);
                  }
                }}
                placeholder={index === 0 ? "e.g. Ace" : "e.g. another nickname"}
                aria-label={`Nickname, alias, or username ${index + 1}`}
                name={`nickname-${index + 1}`}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!selectedNetworks.length}
              className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest disabled:opacity-40"
              onClick={() => onSearchSelected(enteredAliases())}
            >
              Find my socials
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">
          Add your social accounts. Matches are filled in as they are found, and you can edit or reject them.
        </p>
      )}
      {askForAliases && !searching ? (
        <div className="space-y-2 rounded-xl bg-inset px-3 py-3">
          <p className="text-sm">
            We could not find every account from your name. Enter any nicknames, aliases, or usernames
            we should search.
          </p>
          {aliasFields.map((alias, index) => (
            <input
              key={index}
              className="w-full rounded-lg border border-line bg-card px-3 py-2 text-sm"
              value={alias}
              onChange={(event) => setAliasValue(index, event.target.value)}
              onBlur={() => finishAlias(index)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  finishAlias(index);
                }
              }}
              placeholder={index === 0 ? "e.g. Ace" : "e.g. another nickname"}
              aria-label={`Nickname, alias, or username ${index + 1}`}
              name={`alias-${index + 1}`}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
            />
          ))}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
              onClick={submitAliases}
            >
              Search these
            </button>
            <button
              type="button"
              className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-muted"
              onClick={onSkipAliases}
            >
              Skip
            </button>
          </div>
        </div>
      ) : null}
      {(Object.keys(EMPTY_SOCIALS) as Array<keyof typeof EMPTY_SOCIALS>).map((network) => {
        const suggestion = suggestions.find(
          (item) => item.network === network && (!socials[network] || item.url === socials[network]),
        );
        return (
          <div key={network} className="space-y-2">
            <SocialField
              network={network}
              value={socials[network]}
              followers={network === "website" ? 0 : followers[network] ?? 0}
              lookingUp={Boolean(lookingUp[network])}
              name={name}
              onChange={(value) => onChange(network, value)}
            />
            {suggestion ? (
              <div className="rounded-xl bg-inset px-3 py-2">
                <p className="text-sm">
                  Suggested {network}:{" "}
                  <a href={suggestion.url} className="font-semibold text-forest" target="_blank" rel="noreferrer">
                    {suggestion.url}
                  </a>
                </p>
                <p className="text-xs text-muted">{suggestion.reason}</p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
                    onClick={() => onAccept(suggestion)}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-muted"
                    onClick={() => onReject(network)}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest"
                    onClick={() => window.open(suggestion.url, "_blank", "noopener,noreferrer")}
                  >
                    Open
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
