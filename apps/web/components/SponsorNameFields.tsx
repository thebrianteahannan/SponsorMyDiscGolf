import type { PlayerProfile, SponsorshipInterest } from "@/lib/types";

type Field = "shirtSponsor" | "sandbagSponsor" | "retrieverSponsor";

const FIELDS: { interest: SponsorshipInterest; field: Field; label: string; hint: string }[] = [
  { interest: "shirts", field: "shirtSponsor", label: "Shirt sponsor", hint: "Shown on your game avatar's shirt." },
  { interest: "sandbags", field: "sandbagSponsor", label: "Sand bag sponsor", hint: "Shown on your sand bag in the game." },
  { interest: "retrievers", field: "retrieverSponsor", label: "Disc retriever sponsor", hint: "Shown on your disc retriever stick in the game." },
];

export default function SponsorNameFields({ profile, update }: {
  profile: PlayerProfile;
  update: (field: Field, value: string) => void;
}) {
  return FIELDS.filter(({ interest }) => profile.sponsorshipInterests.includes(interest)).map(({ field, label, hint }) => (
    <label key={field} className="block text-sm">
      {label}
      <input
        className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
        maxLength={40}
        placeholder="Sponsor or brand name"
        value={profile[field] ?? ""}
        onChange={(event) => update(field, event.target.value)}
      />
      <span className="mt-1 block text-xs text-muted">{hint}</span>
    </label>
  ));
}
