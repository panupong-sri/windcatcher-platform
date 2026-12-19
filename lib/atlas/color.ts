/** Colours of the Atlas charts on the night-900 surface. Teal is energy the
 * farm delivers, coral is what wakes take; checked with the dataviz validator. */
export const DELIVERED = "#1aa899";
export const LOST = "#e8654f";
export const INK = { text: "#b3c1d4", strong: "#e9eff8", muted: "#8c9eb7", grid: "#1d3150", axis: "#2f4868", surface: "#0b1626" };

type Rgb = [number, number, number];
/** Wind speed lost in the wake drawing: night, ember, coral, pale. */
const WAKE: Rgb[] = [[13, 26, 45], [66, 36, 52], [138, 56, 56], [232, 101, 79], [255, 178, 140], [255, 232, 212]];

export function wake(t: number): Rgb {
  const at = Math.min(1, Math.max(0, t)) * (WAKE.length - 1);
  const i = Math.min(WAKE.length - 2, Math.floor(at));
  return WAKE[i].map((c, j) => c + (WAKE[i + 1][j] - c) * (at - i)) as Rgb;
}
export const WAKE_GRADIENT = `linear-gradient(to right, ${WAKE.map((c) => `rgb(${c.join(",")})`).join(", ")})`;
