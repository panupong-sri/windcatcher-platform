/** Sequential wind-accent ramp (light -> dark teal) shared by every
 * wind-speed-colored surface: the 2D power/wake heatmaps (GridHeatmap),
 * the 3D wake-deficit plane (WakePlane), and the farm layout map. One hue,
 * ordered by magnitude — never a rainbow. */
export const DEFAULT_RAMP = ["#eafbfa", "#bdeeea", "#5fd0c6", "#1ca89c", "#0e6e66"];

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Returns a function mapping t in [0,1] to an [r,g,b] triple (0-255) along `ramp`. */
export function makeColorFn(ramp: string[] = DEFAULT_RAMP): (t: number) => [number, number, number] {
  const rgbs = ramp.map(hexToRgb);
  return (t: number) => {
    const clamped = Math.max(0, Math.min(1, t));
    const scaled = clamped * (rgbs.length - 1);
    const i = Math.min(rgbs.length - 2, Math.floor(scaled));
    const f = scaled - i;
    const [r1, g1, b1] = rgbs[i];
    const [r2, g2, b2] = rgbs[i + 1];
    return [Math.round(r1 + (r2 - r1) * f), Math.round(g1 + (g2 - g1) * f), Math.round(b1 + (b2 - b1) * f)];
  };
}

/** Wake-deficit ramp for the 3D scene, indexed by deficit (0 = free stream,
 * 1 = strongest deficit in view): pale teal -> deep teal-navy. Same hue
 * family as DEFAULT_RAMP but ordered so the *wake* is the dark, visible
 * feature — in 3D the free stream has to stay transparent/pale. */
export const WAKE_RAMP = ["#e3f5f3", "#8fd6ce", "#2fa89d", "#136f73", "#0b3a52"];
