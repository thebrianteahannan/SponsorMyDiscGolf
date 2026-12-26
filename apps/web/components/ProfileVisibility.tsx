export default function ProfileVisibility({
  checked,
  onChange,
  autosave = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  autosave?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 border-b border-line pb-4 text-sm">
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 accent-neon"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        <span className="block font-semibold text-ink">Make my profile public — I'm seeking sponsors</span>
        <span className="mt-1 block text-muted">
            {autosave ? "" : "Save your profile to apply this setting. "}Your profile appears in the Seeking Sponsors list only when this is checked.
        </span>
      </span>
    </label>
  );
}
