import { Suspense } from "react";
import PlayerProfileView from "@/components/PlayerProfileView";
import PageFallback from "@/components/PageFallback";

async function PlayerProfile({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <PlayerProfileView slug={slug} />;
}

export default function PlayerPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<PageFallback label="Loading profile…" />}>
      <PlayerProfile params={params} />
    </Suspense>
  );
}
