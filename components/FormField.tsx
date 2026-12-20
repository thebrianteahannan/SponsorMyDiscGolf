export default function FormField({
  label,
  value,
  onChange,
  onBlur,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  type?: string;
}) {
  return (
    <label className="block text-sm capitalize">
      {label}
      <input
        type={type}
        className="mt-1 w-full rounded-lg border border-line bg-inset px-3 py-2"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
    </label>
  );
}
