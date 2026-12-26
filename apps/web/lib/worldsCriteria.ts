export type WorldsEvent = "pro" | "amateur" | "masters" | "junior";

export type PointsFactors = {
  major: number;
  a: number;
  b: number;
  c: number;
};

export const MIN_EVENTS = 3;

export const PRO_WORLDS_2027 = {
  mpo: { tier2: 1020, tier3: 1010, tier4: 1000, tier5: 990, open: 950 },
  fpo: { tier2: 930, tier3: 910, tier4: 890, tier5: 875, open: 850 },
};

export const AM_WORLDS_2027 = {
  ma1: { us: 970, canada: 940, international: 960, second: 960, points: 2000 },
  fa1: { us: 870, canada: 840, international: 860, points: 100 },
};

export const MASTERS_POINTS_2027: Record<string, number> = {
  MP40: 900,
  MP50: 200,
  MP55: 200,
  MP60: 60,
  MP65: 60,
  FP40: 100,
  FP50: 60,
  FP55: 40,
  MA40: 1000,
  MA50: 500,
  MA55: 500,
  MA60: 300,
  MA65: 100,
  MA70: 20,
  FA40: 75,
  FA50: 40,
  FA55: 40,
  FA60: 10,
  FA65: 10,
};

export const MASTERS_AUTO_2027 = new Set(["FP60", "FP65", "FP70", "FP75", "FP80", "MP70", "MP75", "MP80", "FA70", "FA75", "FA80", "MA75", "MA80"]);

export const JUNIOR_POINTS_2027: Record<string, number> = {
  MJ18: 200,
  MJ15: 100,
  MJ12: 10,
  MJ10: 2,
  FJ18: 10,
  FJ15: 10,
  FJ12: 6,
};

export const JUNIOR_AUTO_2027 = new Set(["MJ08", "FJ10", "FJ08"]);

export const POINTS_FACTORS: Record<string, PointsFactors> = {
  MPO: { major: 15, a: 10, b: 7.5, c: 5 },
  FPO: { major: 9, a: 6, b: 4.5, c: 3 },
  MP40: { major: 12, a: 8, b: 6, c: 4 },
  MP50: { major: 9, a: 6, b: 4.5, c: 3 },
  MP55: { major: 9, a: 6, b: 4.5, c: 3 },
  MP60: { major: 6, a: 4, b: 3, c: 2 },
  MP65: { major: 6, a: 4, b: 3, c: 2 },
  FP40: { major: 6, a: 4, b: 3, c: 2 },
  FP50: { major: 4.5, a: 3, b: 2.25, c: 1.5 },
  FP55: { major: 4.5, a: 3, b: 2.25, c: 1.5 },
  MA1: { major: 15, a: 10, b: 7.5, c: 5 },
  MA2: { major: 12, a: 8, b: 6, c: 4 },
  MA3: { major: 9, a: 6, b: 4.5, c: 3 },
  MA4: { major: 6, a: 4, b: 3, c: 2 },
  MA40: { major: 12, a: 8, b: 6, c: 4 },
  MA50: { major: 9, a: 6, b: 4.5, c: 3 },
  MA55: { major: 9, a: 6, b: 4.5, c: 3 },
  MA60: { major: 6, a: 4, b: 3, c: 2 },
  MA65: { major: 6, a: 4, b: 3, c: 2 },
  MA70: { major: 4.5, a: 3, b: 2.25, c: 1.5 },
  FA1: { major: 9, a: 6, b: 4.5, c: 3 },
  FA2: { major: 6, a: 4, b: 3, c: 2 },
  FA3: { major: 4.5, a: 3, b: 2.25, c: 1.5 },
  FA40: { major: 6, a: 4, b: 3, c: 2 },
  FA50: { major: 4.5, a: 3, b: 2.25, c: 1.5 },
  FA55: { major: 4.5, a: 3, b: 2.25, c: 1.5 },
  FA60: { major: 3, a: 2, b: 1.5, c: 1 },
  FA65: { major: 3, a: 2, b: 1.5, c: 1 },
  MJ18: { major: 6, a: 4, b: 3, c: 2 },
  MJ15: { major: 4.5, a: 3, b: 2.25, c: 1.5 },
  MJ12: { major: 3, a: 2, b: 1.5, c: 1 },
  FJ18: { major: 6, a: 4, b: 3, c: 2 },
  FJ15: { major: 4.5, a: 3, b: 2.25, c: 1.5 },
  FJ12: { major: 3, a: 2, b: 1.5, c: 1 },
};

export function pointsFactor(division: string, tier: string) {
  const factors = POINTS_FACTORS[division.toUpperCase()] ?? POINTS_FACTORS.MA1;
  const value = tier.trim().toUpperCase();
  if (value === "M" || value === "XM") return factors.major;
  if (value === "A" || value === "XA" || value === "ES") return factors.a;
  if (value === "B" || value === "XB") return factors.b;
  return factors.c;
}

export function mastersDivision(female: boolean, pro: boolean, ageFloor: number) {
  const prefix = `${female ? "F" : "M"}${pro ? "P" : "A"}`;
  if (ageFloor >= 80) return `${prefix}80`;
  if (ageFloor >= 75) return `${prefix}75`;
  if (ageFloor >= 70) return `${prefix}70`;
  if (ageFloor >= 65) return `${prefix}65`;
  if (ageFloor >= 60) return `${prefix}60`;
  if (ageFloor >= 55) return `${prefix}55`;
  if (ageFloor >= 50) return `${prefix}50`;
  return `${prefix}40`;
}

export function juniorDivision(female: boolean, ageCap: number) {
  const prefix = female ? "FJ" : "MJ";
  if (ageCap <= 8) return `${prefix}08`;
  if (ageCap <= 10) return `${prefix}10`;
  if (ageCap <= 12) return `${prefix}12`;
  if (ageCap <= 15) return `${prefix}15`;
  return `${prefix}18`;
}
