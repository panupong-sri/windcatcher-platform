/** Distances within a farm, in metres on the flat map around the pin. */
import type { LayoutOption, LayoutPoint } from "./types";

/** Turbines nearer than this shake each other too much; the optimizer never goes below it. */
export const MIN_SPACING_D = 3;

export const between = (a: LayoutPoint, b: LayoutPoint) => Math.hypot(a.x - b.x, a.y - b.y);
/** A metre of tolerance, because positions are rounded. */
export const tooClose = (metres: number, diameterM: number) => metres < MIN_SPACING_D * diameterM - 1;

export const metresText = (m: number) => `${Math.round(m).toLocaleString("en")} m`;
/** "525 m (3.0D)" */
export const distanceText = (m: number, diameterM: number) => `${metresText(m)} (${(m / diameterM).toFixed(1)}D)`;

export type Pair = { a: number; b: number; metres: number };

/** Pairs with no third turbine closer to both. On a grid these are the sides,
 * not the diagonals, and every farm stays connected. */
export function neighbours(layout: LayoutPoint[]): Pair[] {
  const out: Pair[] = [];
  layout.forEach((p, a) => {
    for (let b = a + 1; b < layout.length; b++) {
      const metres = between(p, layout[b]);
      if (!layout.some((q, i) => i !== a && i !== b && Math.max(between(p, q), between(layout[b], q)) < metres - 1)) out.push({ a, b, metres });
    }
  });
  return out;
}

/** Nearest point on the outline. */
export function toEdge(p: LayoutPoint, outline: LayoutPoint[]): { metres: number; at: LayoutPoint } {
  return outline
    .map((a, i) => {
      const b = outline[(i + 1) % outline.length];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      const at = { x: a.x + t * dx, y: a.y + t * dy };
      return { metres: between(p, at), at };
    })
    .reduce((best, side) => (side.metres < best.metres ? side : best));
}

/** One measured length: the two ends, and the turbines they belong to. */
export type Dimension = { metres: number; from: LayoutPoint; to: LayoutPoint };
export type FarmDimensions = {
  /** Between two turbines of one row, and over the longest extent along the rows. */
  row: { step: Dimension | null; all: Dimension };
  /** Between two rows, square to them, and over all rows. Null for a single row. */
  across: { step: Dimension | null; all: Dimension } | null;
};

/** Turns a layout back so that its rows run along x, and forth again. */
export const unturn = (p: LayoutPoint, deg: number): LayoutPoint => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
};
export const turn = (p: LayoutPoint, deg: number): LayoutPoint => unturn(p, -deg);

/** Spacing and size of a regular layout, in the layout's own directions. All
 * points are in the turned-back frame: x along the rows, y across them. */
export function farmDimensions(option: Pick<LayoutOption, "layout" | "withinD" | "betweenD" | "turnDeg">, diameterM: number): FarmDimensions {
  const flat = option.layout.map((p) => unturn(p, option.turnDeg));
  const low = (key: "x" | "y") => flat.reduce((a, b) => (b[key] < a[key] ? b : a));
  const high = (key: "x" | "y") => flat.reduce((a, b) => (b[key] > a[key] ? b : a));
  const dimension = (from: LayoutPoint, to: LayoutPoint, key: "x" | "y"): Dimension => ({ metres: Math.abs(to[key] - from[key]), from, to });
  const pairs = (key: "x" | "y", step: number, same: number | null) =>
    flat.flatMap((a) =>
      flat.filter((b) => Math.abs(b[key] - a[key] - step) < 2 && (same === null || Math.abs(b[key === "x" ? "y" : "x"] - a[key === "x" ? "y" : "x"]) < same)).map((b) => dimension(a, b, key)),
    );
  // The lowest row, at its right end, and the highest rows, so the labels stay apart.
  const row = pairs("x", option.withinD * diameterM, 2).sort((p, q) => p.from.y - q.from.y || q.from.x - p.from.x)[0] ?? null;
  const rowAll = dimension(low("x"), high("x"), "x");
  if (option.betweenD === null) return { row: { step: row, all: rowAll }, across: null };
  const step = pairs("y", option.betweenD * diameterM, null).sort((p, q) => Math.round(q.to.y - p.to.y) || p.from.x + p.to.x - q.from.x - q.to.x)[0] ?? null;
  return { row: { step: row, all: rowAll }, across: { step, all: dimension(low("y"), high("y"), "y") } };
}
