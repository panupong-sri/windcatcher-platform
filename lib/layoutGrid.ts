import type { LayoutPoint } from "./types";

export type GridParams = {
  rows: number;
  cols: number;
  /** Spacing between rows, in rotor diameters. */
  rowSpacingD: number;
  /** Spacing between turbines within a row, in rotor diameters. */
  colSpacingD: number;
  /** Rotation of the whole array around its centroid, degrees. */
  rotationDeg: number;
  /** Per-row horizontal offset (stagger), in rotor diameters. 0 = regular grid. */
  staggerD: number;
};

export const DEFAULT_GRID_PARAMS: GridParams = {
  rows: 4,
  cols: 4,
  rowSpacingD: 5,
  colSpacingD: 5,
  rotationDeg: 0,
  staggerD: 0,
};

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

/** Regular (optionally staggered + rotated) turbine grid, centered on the
 * origin, in metres. Rotor-diameter-relative spacing keeps the layout
 * meaningful across turbine sizes. */
export function generateGrid(params: GridParams, diameterM: number): LayoutPoint[] {
  const rows = Math.max(0, Math.floor(params.rows));
  const cols = Math.max(0, Math.floor(params.cols));
  if (rows === 0 || cols === 0) return [];

  const rowSpacing = params.rowSpacingD * diameterM;
  const colSpacing = params.colSpacingD * diameterM;
  const stagger = params.staggerD * diameterM;

  const raw: LayoutPoint[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      raw.push({
        x: c * colSpacing + (r % 2 === 1 ? stagger : 0),
        y: r * rowSpacing,
      });
    }
  }

  const cx = raw.reduce((s, p) => s + p.x, 0) / raw.length;
  const cy = raw.reduce((s, p) => s + p.y, 0) / raw.length;
  const rad = (params.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return raw.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    return { x: round1(dx * cos - dy * sin), y: round1(dx * sin + dy * cos) };
  });
}
