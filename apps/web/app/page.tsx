import { Suspense } from "react";
import HomeContent from "@/components/HomeContent";
import PageFallback from "@/components/PageFallback";

export default function HomePage() {
  return (
    <Suspense fallback={<PageFallback label="Loading players…" />}>
      <HomeContent />
    </Suspense>
  );
}
