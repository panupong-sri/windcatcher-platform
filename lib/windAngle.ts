/** Shared meteorological-angle <-> world-space conversions for the 3D scene.
 *
 * World axes (three.js, Y-up): +X = East, -Z = North (so the scene reads
 * correctly when viewed from above, matching the 2D WindRose's `polar()`
 * convention of 0deg = North = "up"). `wd` throughout this app is the
 * meteorological convention: the compass bearing the wind blows FROM,
 * clockwise from North. Farm layout x/y (metres) are already aligned to
 * East/North — PyWake applies `wd` directly against them.
 */

const D2R = Math.PI / 180;

/** Unit vector (worldX, worldZ) pointing toward the direction the wind is
 * blowing FROM (i.e. toward the compass bearing `wd`). */
export function sourceDirectionVector(wdDeg: number): [number, number] {
  const rad = wdDeg * D2R;
  return [Math.sin(rad), -Math.cos(rad)];
}

/** Unit vector (worldX, worldZ) pointing in the direction the wind is
 * blowing TOWARD (downwind) — used to orient the wind arrow and the
 * vertical wake-slice plane.
 *
 * Cross-language invariant: in layout space (x=east, y=north, before the
 * `layoutToWorld` Z-flip) this is `(-sin(wd), -cos(wd))`, which MUST match
 * `compute_flow_map_vertical()`'s `downwind` vector in
 * backend/app/services/pywake_calc.py. If you change one, change the other
 * — a mismatch wouldn't crash anything, it would just silently orient the
 * 3D slice at the wrong angle relative to the arrow/turbines. */
export function downwindDirectionVector(wdDeg: number): [number, number] {
  const [sx, sz] = sourceDirectionVector(wdDeg);
  return [-sx, -sz];
}

/** Y-axis yaw (radians) for a turbine nacelle whose unrotated "forward"
 * (rotor) axis points along local +Z, so the rotor faces into the wind
 * (i.e. the nacelle's forward vector equals `sourceDirectionVector(wd)`). */
export function yawFromWindDirection(wdDeg: number): number {
  return Math.PI - wdDeg * D2R;
}

/** Farm layout (x, y) metres -> world (x, z), z negated so +y (north) maps to -Z. */
export function layoutToWorld(x: number, y: number): [number, number] {
  return [x, -y];
}
