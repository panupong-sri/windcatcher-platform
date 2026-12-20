/** Geometry of round charts with north at the top, in a square of side `size`. */
export const spot = (size: number, deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(size / 2 + Math.sin(a) * r).toFixed(1)},${(size / 2 - Math.cos(a) * r).toFixed(1)}`;
};

/** Part of a ring between two radii. */
export const slice = (size: number, deg: number, half: number, r0: number, r1: number) =>
  `M${spot(size, deg - half, r0)}L${spot(size, deg - half, r1)}A${r1},${r1} 0 0 1 ${spot(size, deg + half, r1)}L${spot(size, deg + half, r0)}A${r0},${r0} 0 0 0 ${spot(size, deg - half, r0)}Z`;
