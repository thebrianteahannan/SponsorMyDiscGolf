export type FlightNumbers = {
  speed: number;
  glide: number;
  turn: number;
  fade: number;
};

/** Generic distance-driver flight. No manufacturer mold name. */
export const DRIVER_FLIGHT: FlightNumbers = {
  speed: 12,
  glide: 5,
  turn: -1,
  fade: 3,
};

/**
 * Lathe profile in scene units. Radius 10.55 is a 21.1 cm driver.
 * Height runs from the underside to a modest dome and a thin rim.
 */
export const DRIVER_PROFILE: Array<[number, number]> = [
  [0, 0.58],
  [4.2, 0.57],
  [6.8, 0.54],
  [7.9, 0.48],
  [8.35, 0.28],
  [9.15, 0.1],
  [10.05, -0.02],
  [10.55, -0.12],
  [10.55, -0.28],
  [10.28, -0.5],
  [9.55, -0.64],
  [8.7, -0.56],
  [8.35, -0.4],
  [7.2, -0.34],
  [3.6, -0.3],
  [0, -0.28],
];

export const PLATE_RADIUS = 8.35;
export const STAMP_RADIUS = 7.7;
export const STAMP_HEIGHT = 0.64;
export const DISC_RADIUS = 10.55;
