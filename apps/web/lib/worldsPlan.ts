import { pointsFactor } from "@/lib/worldsCriteria";
import type { PastTournament } from "@/lib/types";

export type PlayRecipe = {
  events: number;
  tier: "C" | "B" | "A";
  beat: number;
  text: string;
};

function median(values: number[]) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

export function typicalFinish(events: PastTournament[], division: string) {
  const rows = events.filter((event) => !division || !event.division || event.division === division);
  const beaten = rows
    .map((event) => {
      const factor = pointsFactor(event.division || division, event.tier || "C");
      return factor ? (event.points ?? 0) / factor : 0;
    })
    .filter((value) => value > 0);
  const places = rows.map((event) => Number(String(event.place ?? "").replace(/\D/g, ""))).filter((value) => value > 0);
  const typicalBeaten = Math.max(1, Math.round(median(beaten) || 20));
  const typicalField = Math.max(typicalBeaten, median(places) || 0, 24);
  return { typicalBeaten, typicalField };
}

function recipeText(events: number, tier: string, beat: number, division: string) {
  const eventWord = events === 1 ? "event" : "events";
  return `Play ${events} ${tier}-tier ${eventWord} in ${division} and beat about ${beat} player${beat === 1 ? "" : "s"} at each.`;
}

export function remainingPlayRecipes({
  pointsNeeded,
  eventsNeeded,
  division,
  events,
}: {
  pointsNeeded: number;
  eventsNeeded: number;
  division: string;
  events: PastTournament[];
}): PlayRecipe[] {
  if (pointsNeeded <= 0 && eventsNeeded <= 0) return [];
  const { typicalBeaten, typicalField } = typicalFinish(events, division);
  const tiers: Array<"C" | "B" | "A"> = ["B", "A", "C"];
  return tiers.map((tier) => {
    const factor = pointsFactor(division, tier);
    const winBeaten = Math.max(typicalField, typicalBeaten);
    const typicalPoints = Math.max(factor, typicalBeaten * factor);
    const winPoints = Math.max(factor, winBeaten * factor);
    const eventsForPoints = pointsNeeded > 0 ? Math.ceil(pointsNeeded / typicalPoints) : 0;
    const eventsIfWinning = pointsNeeded > 0 ? Math.ceil(pointsNeeded / winPoints) : 0;
    const useWin = eventsForPoints > 6 && eventsIfWinning < eventsForPoints;
    const eventsNeededForPlan = Math.max(eventsNeeded, useWin ? eventsIfWinning : eventsForPoints, pointsNeeded > 0 ? 1 : eventsNeeded);
    const beatTarget = useWin ? winBeaten : typicalBeaten;
    const beat = pointsNeeded > 0 ? Math.max(1, Math.ceil(pointsNeeded / (eventsNeededForPlan * factor))) : beatTarget;
    const cappedBeat = Math.min(Math.max(beat, 1), Math.max(winBeaten, beat));
    return {
      events: eventsNeededForPlan,
      tier,
      beat: cappedBeat,
      text: recipeText(eventsNeededForPlan, tier, cappedBeat, division),
    };
  });
}

export function ratingPlayAdvice(eventsNeeded: number, ratingNeeded: number, worldsYear: number) {
  const parts = [];
  if (eventsNeeded > 0) {
    parts.push(`Play ${eventsNeeded} more PDGA event${eventsNeeded === 1 ? "" : "s"} this season.`);
  }
  if (ratingNeeded > 0) {
    parts.push(`Raise your rating by ${ratingNeeded} point${ratingNeeded === 1 ? "" : "s"} before the February ${worldsYear} ratings update.`);
  }
  return parts;
}
