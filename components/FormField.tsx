"use client";

export default function FormField({
  label,
  value,
  onChange,
  onBlur,
  type = "text",
  openHref,
  readOnly = false,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  type?: string;
  openHref?: string;
  readOnly?: boolean;
  required?: boolean;
}) {
  const field = (
    <input
      type={type}
      readOnly={readOnly}
      required={required}
      aria-label={openHref !== undefined ? label : undefined}
      className={`rounded-lg border border-line bg-inset px-3 py-2 ${openHref !== undefined ? "w-full" : "mt-1 w-full"}`}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
    />
  );

  if (openHref === undefined) {
    return (
      <label className="block text-sm capitalize">
        {label}
        {field}
      </label>
    );
  }

  return (
    <div>
      <p className="text-sm capitalize">{label}</p>
      <div className="mt-1 flex items-center gap-2">
        <div className="min-w-0 flex-1">{field}</div>
        <button
          type="button"
          disabled={!openHref}
          className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-forest disabled:cursor-not-allowed disabled:text-muted"
          onClick={() => {
            if (openHref) window.open(openHref, "_blank", "noopener,noreferrer");
          }}
        >
          Open
        </button>
      </div>
    </div>
  );
}
