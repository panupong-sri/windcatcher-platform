import { describe, expect, it } from "vitest";
import { distanceText, farmDimensions, neighbours, toEdge, tooClose, turn, unturn } from "./distances";
import type { LayoutPoint } from "./types";

const D = 175;
const grid = (cols: number, rows: number, dx: number, dy: number, shift = 0): LayoutPoint[] =>
  Array.from({ length: cols * rows }, (_, i) => ({ x: (i % cols) * dx + (Math.floor(i / cols) % 2) * shift, y: Math.floor(i / cols) * dy }));

describe("distances", () => {
  it("write metres first, then rotor diameters", () => {
    expect(distanceText(525, D)).toBe("525 m (3.0D)");
    expect(distanceText(1312.4, D)).toBe("1,312 m (7.5D)");
    expect([tooClose(524.2, D), tooClose(523, D)]).toEqual([false, true]);
  });

  it("join the sides of a grid, not its diagonals", () => {
    expect(neighbours(grid(3, 3, 525, 525)).map((p) => Math.round(p.metres))).toEqual(Array(12).fill(525));
    expect(neighbours(grid(3, 2, 400, 800)).map((p) => p.metres).sort()).toEqual([400, 400, 400, 400, 800, 800, 800]);
    expect(neighbours(grid(5, 1, 600, 0))).toHaveLength(4);
  });

  it("join staggered rows on the slant", () => {
    const slant = Math.hypot(300, 600);
    expect(neighbours(grid(3, 2, 600, 600, 300)).filter((p) => Math.abs(p.metres - slant) < 1)).toHaveLength(5);
  });

  it("keep every farm connected", () => {
    const layout = Array.from({ length: 40 }, (_, i) => ({ x: Math.round(Math.sin(i * 12.9) * 3000), y: Math.round(Math.cos(i * 78.2) * 3000) }));
    const group = layout.map((_, i) => i);
    for (const { a, b } of neighbours(layout)) {
      const [keep, drop] = [group[a], group[b]];
      group.forEach((g, i) => {
        if (g === drop) group[i] = keep;
      });
    }
    expect(new Set(group).size).toBe(1);
  });

  it("measure to the nearest side or corner, from inside and outside", () => {
    const site = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 800 }, { x: 0, y: 800 }];
    expect(toEdge({ x: 200, y: 500 }, site)).toEqual({ metres: 200, at: { x: 0, y: 500 } });
    expect(toEdge({ x: 1300, y: 1200 }, site)).toEqual({ metres: 500, at: { x: 1000, y: 800 } });
  });

  it.each([0, 4, 91, 200, 359])("find spacing and size of a farm turned %i°", (deg) => {
    const option = (layout: LayoutPoint[], withinD: number, betweenD: number | null) =>
      farmDimensions({ layout: layout.map((p) => turn(p, deg)), withinD, betweenD, turnDeg: deg }, 100);
    const m = (d: { metres: number } | null | undefined) => d && Math.round(d.metres);
    const square = option(grid(2, 3, 300, 450).slice(0, 5), 3, 4.5);
    expect([m(square.row.step), m(square.row.all), m(square.across!.step), m(square.across!.all)]).toEqual([300, 300, 450, 900]);
    const staggered = option(grid(3, 2, 400, 400, 200), 4, 4);
    expect([m(staggered.row.step), m(staggered.row.all), m(staggered.across!.step)]).toEqual([400, 1000, 400]);
    const row = option(grid(5, 1, 300, 0), 3, null);
    expect([m(row.row.step), m(row.row.all), row.across]).toEqual([300, 1200, null]);
  });

  it("turn clockwise", () => {
    const p = turn({ x: 100, y: 0 }, 90);
    expect([Math.round(p.x), Math.round(p.y)]).toEqual([0, -100]);
    expect(unturn(p, 90).x).toBeCloseTo(100);
  });
});
