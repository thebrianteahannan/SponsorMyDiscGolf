"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { sponsorshipInterestsFor } from "@/lib/blankProfile";
import { BRAND_ITEMS, BRANDS_BY_ITEM, type BrandItem } from "@/lib/brandItems";
import { interestLabel } from "@/lib/format";
import type { PlayerProfile } from "@/lib/types";

const INITIAL_COUNT = 16;

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ø/gi, "o").toLowerCase().trim();
}

export default function FavoriteBrandsField({
  profile,
  setProfile,
}: {
  profile: PlayerProfile;
  setProfile: Dispatch<SetStateAction<PlayerProfile>>;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [selectedItem, setSelectedItem] = useState<BrandItem>("discs");
  const allowed = sponsorshipInterestsFor(profile.division);
  const items = BRAND_ITEMS.filter((item) => allowed.includes(item));
  const item = items.includes(selectedItem) ? selectedItem : "discs";
  const value = profile.favoriteBrandsByItem?.[item] ?? [];
  const search = normalize(query);
  const brands = BRANDS_BY_ITEM[item];
  const matches = search ? brands.filter((brand) => normalize(brand).includes(search)) : brands;
  const visible = search || expanded ? matches : matches.slice(0, INITIAL_COUNT);

  function toggle(brand: string) {
    setProfile((current) => {
      const selected = current.favoriteBrandsByItem?.[item] ?? [];
      return {
        ...current,
        favoriteBrandsByItem: {
          ...current.favoriteBrandsByItem,
          [item]: selected.includes(brand) ? selected.filter((entry) => entry !== brand) : [...selected, brand],
        },
      };
    });
  }

  return (
    <section className="mt-6 space-y-4 rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-2xl text-forest-dark">Favorite brands</h2>
      <p className="text-sm text-muted">Choose an item, then select your favorite brands for it. They will appear on your profile.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter brands by sponsor item">
        {items.map((entry) => {
          const count = profile.favoriteBrandsByItem?.[entry]?.length ?? 0;
          return (
            <button
              key={entry}
              type="button"
              aria-pressed={item === entry}
              onClick={() => {
                setSelectedItem(entry);
                setQuery("");
                setExpanded(false);
              }}
              className={`rounded-full border px-3 py-1 text-sm ${item === entry ? "border-neon bg-neon text-desk" : "border-line text-ink hover:border-neon"}`}
            >
              {interestLabel(entry)}{count ? ` (${count})` : ""}
            </button>
          );
        })}
      </div>
      {value.length ? (
        <div className="flex flex-wrap gap-2" aria-label={`Selected favorite brands for ${interestLabel(item)}`}>
          {value.map((brand) => (
            <button
              key={brand}
              type="button"
              onClick={() => toggle(brand)}
              aria-label={`Remove ${brand}`}
              className="rounded-full border border-neon bg-inset px-3 py-1 text-sm text-neon"
            >
              {brand} <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      ) : null}
      <input
        type="search"
        aria-label="Search disc golf brands"
        placeholder={`Search ${brands.length} brands for ${interestLabel(item).toLowerCase()}`}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
        className="w-full rounded-lg border border-line bg-inset px-3 py-2 text-sm"
      />
      {visible.length ? (
        <div className={`grid gap-2 sm:grid-cols-2 ${expanded || search ? "max-h-96 overflow-y-auto pr-1" : ""}`}>
          {visible.map((brand) => (
            <label key={brand} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm">
              <input type="checkbox" checked={value.includes(brand)} onChange={() => toggle(brand)} />
              {brand}
            </label>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted">No brands match your search.</p>
      )}
      {!search && brands.length > INITIAL_COUNT ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
          className="text-sm font-semibold text-forest"
        >
          {expanded ? "Show fewer brands" : `Show all ${brands.length} brands`}
        </button>
      ) : null}
      {profile.favoriteBrands?.length ? (
        <div className="border-t border-line pt-4">
          <p className="mb-2 text-sm text-muted">Previously selected favorite brands</p>
          <div className="flex flex-wrap gap-2">
            {profile.favoriteBrands.map((brand) => (
              <button
                key={brand}
                type="button"
                onClick={() => setProfile((current) => ({ ...current, favoriteBrands: (current.favoriteBrands ?? []).filter((entry) => entry !== brand) }))}
                aria-label={`Remove previous favorite ${brand}`}
                className="rounded-full border border-line bg-inset px-3 py-1 text-sm text-ink"
              >
                {brand} <span aria-hidden="true">×</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

export function FavoriteBrandsDisplay({ player }: { player: PlayerProfile }) {
  return (
    <div className="space-y-4">
      {BRAND_ITEMS.map((item) => {
        const brands = player.favoriteBrandsByItem?.[item] ?? [];
        if (!brands.length) return null;
        return (
          <div key={item}>
            <p className="mb-2 text-sm font-semibold text-forest-dark">{interestLabel(item)}</p>
            <ul className="flex flex-wrap gap-2">
              {brands.map((brand) => (
                <li key={brand} className="rounded-full bg-inset px-3 py-1 text-sm text-forest-dark">{brand}</li>
              ))}
            </ul>
          </div>
        );
      })}
      {player.favoriteBrands?.length ? (
        <ul className="flex flex-wrap gap-2">
          {player.favoriteBrands.map((brand) => (
            <li key={brand} className="rounded-full bg-inset px-3 py-1 text-sm text-forest-dark">{brand}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
