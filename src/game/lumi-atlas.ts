// Measured opaque-pixel baselines for lumi-v1.png; see asset-inspection.json.
// Frames retain their original pixels; origin alignment prevents foot drift.
export const lumiBaselines = [
  [295 / 313, 298 / 313, 298 / 313, 294 / 313],
  [293 / 314, 291 / 314, 293 / 314, 290 / 314],
  [288 / 313, 282 / 313, 288 / 313, 285 / 313],
  [285 / 314, 287 / 314, 288 / 314, 289 / 314],
] as const;

// Grip points in the idle and two walking frames, in the same row order.
export const lampHands = [
  [
    [0.76, 0.72],
    [0.78, 0.63],
    [0.74, 0.65],
  ],
  [
    [0.3, 0.73],
    [0.24, 0.6],
    [0.25, 0.61],
  ],
  [
    [0.73, 0.69],
    [0.74, 0.55],
    [0.75, 0.58],
  ],
  [
    [0.74, 0.72],
    [0.73, 0.43],
    [0.73, 0.46],
  ],
] as const;
