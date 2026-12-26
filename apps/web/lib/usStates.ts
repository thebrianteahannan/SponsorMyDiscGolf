export type UsState = {
  abbr: string;
  name: string;
  members2025: number;
  row: number;
  col: number;
};

export const US_STATES: UsState[] = [
  { abbr: "AK", name: "Alaska", members2025: 341, row: 0, col: 0 },
  { abbr: "ME", name: "Maine", members2025: 837, row: 0, col: 10 },
  { abbr: "VT", name: "Vermont", members2025: 432, row: 1, col: 9 },
  { abbr: "NH", name: "New Hampshire", members2025: 556, row: 1, col: 10 },
  { abbr: "WA", name: "Washington", members2025: 2507, row: 2, col: 0 },
  { abbr: "ID", name: "Idaho", members2025: 768, row: 2, col: 1 },
  { abbr: "MT", name: "Montana", members2025: 432, row: 2, col: 2 },
  { abbr: "ND", name: "North Dakota", members2025: 256, row: 2, col: 3 },
  { abbr: "MN", name: "Minnesota", members2025: 2162, row: 2, col: 4 },
  { abbr: "WI", name: "Wisconsin", members2025: 2507, row: 2, col: 5 },
  { abbr: "MI", name: "Michigan", members2025: 4381, row: 2, col: 6 },
  { abbr: "NY", name: "New York", members2025: 2012, row: 2, col: 8 },
  { abbr: "MA", name: "Massachusetts", members2025: 1293, row: 2, col: 9 },
  { abbr: "OR", name: "Oregon", members2025: 2198, row: 3, col: 0 },
  { abbr: "NV", name: "Nevada", members2025: 632, row: 3, col: 1 },
  { abbr: "WY", name: "Wyoming", members2025: 147, row: 3, col: 2 },
  { abbr: "SD", name: "South Dakota", members2025: 426, row: 3, col: 3 },
  { abbr: "IA", name: "Iowa", members2025: 2747, row: 3, col: 4 },
  { abbr: "IL", name: "Illinois", members2025: 3186, row: 3, col: 5 },
  { abbr: "IN", name: "Indiana", members2025: 2247, row: 3, col: 6 },
  { abbr: "OH", name: "Ohio", members2025: 3364, row: 3, col: 7 },
  { abbr: "PA", name: "Pennsylvania", members2025: 2600, row: 3, col: 8 },
  { abbr: "NJ", name: "New Jersey", members2025: 837, row: 3, col: 9 },
  { abbr: "CT", name: "Connecticut", members2025: 703, row: 3, col: 10 },
  { abbr: "RI", name: "Rhode Island", members2025: 178, row: 2, col: 10 },
  { abbr: "CA", name: "California", members2025: 5705, row: 4, col: 0 },
  { abbr: "UT", name: "Utah", members2025: 1181, row: 4, col: 1 },
  { abbr: "CO", name: "Colorado", members2025: 2641, row: 4, col: 2 },
  { abbr: "NE", name: "Nebraska", members2025: 677, row: 4, col: 3 },
  { abbr: "MO", name: "Missouri", members2025: 2446, row: 4, col: 4 },
  { abbr: "KY", name: "Kentucky", members2025: 1442, row: 4, col: 5 },
  { abbr: "WV", name: "West Virginia", members2025: 406, row: 4, col: 6 },
  { abbr: "VA", name: "Virginia", members2025: 2152, row: 4, col: 7 },
  { abbr: "MD", name: "Maryland", members2025: 942, row: 4, col: 8 },
  { abbr: "DE", name: "Delaware", members2025: 266, row: 4, col: 9 },
  { abbr: "AZ", name: "Arizona", members2025: 1487, row: 5, col: 1 },
  { abbr: "NM", name: "New Mexico", members2025: 505, row: 5, col: 2 },
  { abbr: "KS", name: "Kansas", members2025: 1501, row: 5, col: 3 },
  { abbr: "AR", name: "Arkansas", members2025: 910, row: 5, col: 4 },
  { abbr: "TN", name: "Tennessee", members2025: 2339, row: 5, col: 5 },
  { abbr: "NC", name: "North Carolina", members2025: 4059, row: 5, col: 6 },
  { abbr: "SC", name: "South Carolina", members2025: 1877, row: 5, col: 7 },
  { abbr: "OK", name: "Oklahoma", members2025: 1696, row: 6, col: 3 },
  { abbr: "LA", name: "Louisiana", members2025: 757, row: 6, col: 4 },
  { abbr: "MS", name: "Mississippi", members2025: 727, row: 6, col: 5 },
  { abbr: "AL", name: "Alabama", members2025: 1608, row: 6, col: 6 },
  { abbr: "GA", name: "Georgia", members2025: 2748, row: 6, col: 7 },
  { abbr: "TX", name: "Texas", members2025: 6219, row: 7, col: 3 },
  { abbr: "FL", name: "Florida", members2025: 3970, row: 7, col: 7 },
  { abbr: "HI", name: "Hawaii", members2025: 165, row: 7, col: 0 },
  { abbr: "DC", name: "District of Columbia", members2025: 41, row: 4, col: 10 },
];

export function stateByAbbr(abbr: string) {
  return US_STATES.find((state) => state.abbr === abbr.toUpperCase()) ?? null;
}

export function stateAbbrFrom(value: string) {
  const raw = value.trim();
  const match = US_STATES.find(
    (state) => state.abbr.toLowerCase() === raw.toLowerCase() || state.name.toLowerCase() === raw.toLowerCase(),
  );
  return match?.abbr ?? "";
}

export function stateFromHometown(hometown: string) {
  const parts = hometown.split(",").map((part) => part.trim()).filter(Boolean);
  const raw = parts.at(-1) ?? "";
  const match = US_STATES.find(
    (state) => state.abbr.toLowerCase() === raw.toLowerCase() || state.name.toLowerCase() === raw.toLowerCase(),
  );
  return match?.abbr ?? "";
}
