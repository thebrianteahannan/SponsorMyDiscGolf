import { Suspense } from "react";
import FeaturedPlayers from "@/components/FeaturedPlayers";
import PageFallback from "@/components/PageFallback";

export default function FeaturedPage() {
  return (
    <Suspense fallback={<PageFallback label="Loading featured players…" />}>
      <FeaturedPlayers />
    </Suspense>
  );
}
