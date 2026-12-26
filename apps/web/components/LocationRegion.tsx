"use client";

import { useSyncExternalStore } from "react";
import { locationWithRegion, regionVersion, subscribeRegions } from "@/lib/regions";

export function useRegions() {
  return useSyncExternalStore(subscribeRegions, regionVersion, () => -1);
}

export default function LocationRegion({
  location,
  region,
}: {
  location?: string;
  region?: string;
}) {
  const version = useRegions();
  return <>{version < 0 ? location || "" : locationWithRegion(location, region)}</>;
}
