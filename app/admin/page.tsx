import { Suspense } from "react";
import AdminPlayers from "@/components/AdminPlayers";
import PageFallback from "@/components/PageFallback";

export default function AdminPage() {
  return (
    <Suspense fallback={<PageFallback label="Loading admin players…" />}>
      <AdminPlayers />
    </Suspense>
  );
}
