import type { CareerStats } from "@/lib/types";

export function mergeCareerStats(incoming?: CareerStats, current?: CareerStats): CareerStats | undefined {
  if (!incoming) return current;
  if (!current || incoming.pdgaNumber !== current.pdgaNumber) return incoming;
  if (current.updatedAt > incoming.updatedAt) return current;
  if (incoming.thousandRatedRounds === undefined && current.thousandRatedRounds !== undefined) {
    return {
      ...incoming,
      highestRound: current.highestRound,
      thousandRatedRounds: current.thousandRatedRounds,
    };
  }
  return incoming;
}
