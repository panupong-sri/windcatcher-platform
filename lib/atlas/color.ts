/** Colours of the Atlas charts on the night-900 surface. Teal is energy the
 * farm delivers, coral is what wakes take; checked with the dataviz validator. */
export const DELIVERED = "#1aa899";
export const LOST = "#e8654f";
export const INK = { text: "#b3c1d4", strong: "#e9eff8", muted: "#8c9eb7", grid: "#1d3150", axis: "#2f4868", surface: "#0b1626" };

type Rgb = [number, number, number];
/** Wind speed lost in the wake drawing: night, ember, coral, pale. */
const WAKE: Rgb[] = [[13, 26, 45], [66, 36, 52], [138, 56, 56], [232, 101, 79], [255, 178, 140], [255, 232, 212]];

function ramp(stops: Rgb[], t: number): Rgb {
  const at = Math.min(1, Math.max(0, t)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(at));
  return stops[i].map((c, j) => c + (stops[i + 1][j] - c) * (at - i)) as Rgb;
}

export const wake = (t: number) => ramp(WAKE, t);
export const WAKE_GRADIENT = `linear-gradient(to right, ${WAKE.map((c) => `rgb(${c.join(",")})`).join(", ")})`;

/** Wind on the world map: night to teal to pale. Lightness rises steadily. */
const GLOW: Rgb[] = [[15, 28, 47], [17, 58, 78], [18, 96, 108], [26, 148, 139], [92, 199, 172], [176, 232, 208], [240, 253, 246]];
/** t from 0 to 1. */
export const glow = (t: number) => ramp(GLOW, t);
export const css = (c: Rgb) => `rgb(${c.map(Math.round).join(",")})`;
export const GLOW_GRADIENT = `linear-gradient(to right, ${GLOW.map(css).join(", ")})`;
/** Thailand among other countries. */
export const HOME = "#cf8f24";
