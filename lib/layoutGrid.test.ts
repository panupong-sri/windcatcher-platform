import { describe, it, expect } from "vitest";
import { generateGrid } from "./layoutGrid";

describe("generateGrid", () => {
  it("places a 2x2 grid at the expected spacing, centered on the origin", () => {
    const points = generateGrid(
      { rows: 2, cols: 2, rowSpacingD: 5, colSpacingD: 5, rotationDeg: 0, staggerD: 0 },
      100
    );
    expect(points).toHaveLength(4);
    const xs = points.map((p) => p.x).sort((a, b) => a - b);
    const ys = points.map((p) => p.y).sort((a, b) => a - b);
    expect(xs).toEqual([-250, -250, 250, 250]);
    expect(ys).toEqual([-250, -250, 250, 250]);
  });

  it("returns an empty layout for zero rows or columns", () => {
    expect(generateGrid({ rows: 0, cols: 4, rowSpacingD: 5, colSpacingD: 5, rotationDeg: 0, staggerD: 0 }, 80)).toEqual([]);
    expect(generateGrid({ rows: 4, cols: 0, rowSpacingD: 5, colSpacingD: 5, rotationDeg: 0, staggerD: 0 }, 80)).toEqual([]);
  });

  it("a 90deg rotation swaps row/column axes", () => {
    const points = generateGrid(
      { rows: 1, cols: 2, rowSpacingD: 5, colSpacingD: 5, rotationDeg: 90, staggerD: 0 },
      80
    );
    // Two points 400m apart along x before rotation should now be ~400m apart along y.
    expect(Math.abs(points[0].x - points[1].x)).toBeLessThan(1);
    expect(Math.abs(points[0].y - points[1].y)).toBeCloseTo(400, 0);
  });
});
