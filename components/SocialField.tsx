"use client";

function socialHref(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export default function SocialField({
  label,
  value,
  onChange,
  onSearchOther,
  searching,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSearchOther: () => void;
  searching: boolean;
}) {
  const href = socialHref(value);

  return (
    <div>
      <label className="block text-sm capitalize">
        {label}
        <input
          className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!href}
          className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest disabled:cursor-not-allowed disabled:text-muted"
          onClick={() => {
            if (href) window.open(href, "_blank", "noopener,noreferrer");
          }}
        >
          Open
        </button>
        <button
          type="button"
          disabled={searching}
          className="rounded-full border border-line px-3 py-1 text-xs font-semibold uppercase tracking-wide text-forest disabled:cursor-not-allowed disabled:text-muted"
          onClick={onSearchOther}
        >
          {searching ? "Searching…" : "Other options"}
        </button>
      </div>
    </div>
  );
}
