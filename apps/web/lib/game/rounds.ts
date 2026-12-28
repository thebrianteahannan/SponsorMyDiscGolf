import { FT, STARTER_HOLE, createHole, type GameCourse, type Hole } from "./holes";
import { clearMandoTrees } from "./mandos";

export const ROUND_LENGTHS = [3, 9, 18] as const;
export type RoundLength = (typeof ROUND_LENGTHS)[number];

const second = clearMandoTrees({
  ...createHole("starter-2", {
    name: "Birch Hollow", distance: 240, par: 3, dogleg: -25, fairwayWidth: 55,
    density: "wooded", water: false, seed: 314, forest: "birch",
  }),
  note: "A downhill wooded hole. Throw through the double mando.",
  terrain: { elevation: -12 * FT, undulation: 3 * FT },
  mandos: [{ kind: "double", at: 0.35, offset: 0, width: 40 * FT, side: 1 }],
});

const third: Hole = {
  ...createHole("starter-3", {
    name: "Lakeside Climb", distance: 480, par: 4, dogleg: 30, fairwayWidth: 80,
    density: "open", water: true, seed: 808, forest: "mixed",
  }),
  note: "A long uphill par 4 finishing at a raised basket.",
  terrain: { elevation: 15 * FT, undulation: 4 * FT },
  raisedBasket: { style: "wood", height: 5 * FT },
};

export const TEST_COURSE: GameCourse = {
  id: "test-course",
  name: "Pine Ridge Test Course",
  location: "Practice course",
  holes: [STARTER_HOLE, second, third],
  createdAt: "2026-01-01T00:00:00.000Z",
};

export type CourseRound = { course: GameCourse; holes: Hole[]; index: number; scores: number[]; match?: number };

export const roundLengthsFor = (course: GameCourse) => ROUND_LENGTHS.filter((n) => course.holes.length >= n);

export function startRound(course: GameCourse, length: RoundLength = 3): CourseRound | null {
  if (course.holes.length < length) return null;
  return { course, holes: course.holes.slice(0, length), index: 0, scores: [] };
}

export function nextHole(round: CourseRound, strokes: number): CourseRound {
  return { ...round, scores: [...round.scores.slice(0, round.index), strokes], index: round.index + 1 };
}

export function roundTotals(round: CourseRound, current?: number) {
  const scores = current === undefined ? round.scores : [...round.scores.slice(0, round.index), current];
  const par = scores.reduce((sum, _, i) => sum + round.holes[i].par, 0);
  const strokes = scores.reduce((sum, s) => sum + s, 0);
  return { scores, strokes, par, relative: strokes - par };
}

/** Hole number shown on the tee sign. */
export function holeNumber(hole: Hole) {
  const named = hole.name.match(/(?:—\s*|\b)Hole\s+(\d+)\s*$/i);
  if (named) return named[1];
  const i = TEST_COURSE.holes.findIndex((h) => h.id === hole.id);
  return String(i >= 0 ? i + 1 : 1);
}
