export default function PageFallback({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 text-muted sm:px-6">{label}</div>
  );
}
