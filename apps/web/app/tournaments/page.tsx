import { Suspense } from "react";
import TournamentFinder from "@/components/TournamentFinder";
import PageFallback from "@/components/PageFallback";

export default function TournamentsPage() {
  return (
    <Suspense fallback={<PageFallback label="Loading tournaments…" />}>
      <TournamentFinder />
    </Suspense>
  );
}
