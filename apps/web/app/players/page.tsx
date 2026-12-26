import { Suspense } from "react";
import PlayerDirectory from "@/components/PlayerDirectory";
import PageFallback from "@/components/PageFallback";

export default function PlayersPage() {
  return (
    <Suspense fallback={<PageFallback label="Loading directory…" />}>
      <PlayerDirectory />
    </Suspense>
  );
}
