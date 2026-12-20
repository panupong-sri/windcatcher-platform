import { describe, expect, it } from "vitest";
import { bestSpot, circuits, networkM, perCircuit, planCables, type CableChoice } from "./cables";
import { between } from "./distances";
import { findShore } from "./shore";
import type { LayoutPoint } from "./types";

const grid = (rows: number, cols: number, step = 800) => Array.from({ length: rows * cols }, (_, i) => ({ x: (i % cols) * step, y: Math.floor(i / cols) * step }));
/** Fixed scatter, so a failure can be repeated. */
const scatter = (n: number) => Array.from({ length: n }, (_, i) => ({ x: Math.round((Math.sin(i * 12.9898) * 43758.5453 % 1) * 5000), y: Math.round((Math.sin(i * 78.233) * 12543.123 % 1) * 5000) }));
const total = (layout: LayoutPoint[], at: LayoutPoint, most: number) => circuits(layout, at, most, 3000).reduce((s, c) => s + c.km, 0);

describe("circuits", () => {
  it.each([[grid(6, 10), 10], [scatter(37), 7], [scatter(60), 1], [grid(1, 1), 5]])("join every turbine once within the limit", (layout, most) => {
    const all = circuits(layout, { x: 1500, y: -900 }, most, 3000);
    expect(all.flatMap((c) => c.turbines).sort((a, b) => a - b)).toEqual(layout.map((_, i) => i));
    for (const c of all) {
      expect(c.turbines.length).toBeLessThanOrEqual(most);
      expect(c.mw).toBe(c.turbines.length * 3);
      expect(c.spans.filter((s) => s.b === null)).toHaveLength(1);
      // As many cables as turbines, and all of them reached from the substation.
      expect(c.spans).toHaveLength(c.turbines.length);
      const reached = new Set([c.spans.find((s) => s.b === null)!.a]);
      for (let i = 0; i < c.turbines.length; i++)
        for (const { a, b } of c.spans) if (b !== null && (reached.has(a) || reached.has(b))) reached.add(a).add(b);
      expect(reached.size).toBe(c.turbines.length);
    }
  });
  it("give the shortest network when nothing limits them", () => {
    for (const layout of [grid(5, 8), scatter(40)]) {
      const at = { x: 1100, y: 1300 };
      expect(total(layout, at, 60)).toBeCloseTo(networkM([at, ...layout]) / 1000, 6);
    }
  });
  it("get longer as the limit gets tighter", () => {
    const layout = grid(6, 10);
    const lengths = [1, 5, 10, 60].map((most) => total(layout, { x: -2000, y: 0 }, most));
    expect([...lengths].sort((a, b) => b - a)).toEqual(lengths);
  });
  it("count turbines per cable", () => {
    expect(perCircuit(30, 3000)).toBe(10);
    expect(perCircuit(30, 4200)).toBe(7);
    expect(perCircuit(5, 15000)).toBe(1);
  });
  it("find the shortest network", () => {
    expect(networkM([{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 100, y: 100 }, { x: 100, y: 0 }])).toBe(300);
    expect(networkM([{ x: 0, y: 0 }])).toBe(0);
  });
});

describe("best spot", () => {
  it.each([grid(6, 10), scatter(25), grid(1, 8), grid(1, 2), grid(1, 1)])("stays clear of turbines and is no worse than beside the middle one", (...layout) => {
    const at = bestSpot(layout, 120, 10);
    for (const p of layout) expect(between(p, at)).toBeGreaterThanOrEqual(120);
    const mid = layout[Math.floor(layout.length / 2)];
    if (layout.length > 2) expect(total(layout, at, 10)).toBeLessThanOrEqual(total(layout, { x: mid.x, y: mid.y - 300 }, 10) + 0.3);
  });
  it("stays on the drawn site", () => {
    const boundary = [{ x: -100, y: -100 }, { x: 7300, y: -100 }, { x: 7300, y: 500 }, { x: -100, y: 500 }];
    const at = bestSpot(grid(1, 10), 120, 4, boundary);
    expect(at.y).toBeGreaterThan(-100);
    expect(at.y).toBeLessThan(500);
  });
  it("is quick enough to follow a drag", () => {
    const start = performance.now();
    bestSpot(scatter(60), 120, 6);
    expect(performance.now() - start).toBeLessThan(1500);
    console.log("best spot, 60 turbines:", Math.round(performance.now() - start), "ms");
  });
});

describe("cable plan", () => {
  const choice: CableChoice = { substation: { x: 0, y: -500 }, onShore: false, grid: null, maxMw: 30 };
  const shore = { x: 0, y: -10500 };
  const plan = (c: Partial<CableChoice>, atSea = true) => planCables(grid(2, 5), 120, 3000, { ...choice, ...c }, { atSea, shore: atSea ? shore : null })!;
  it("measures the link to the nearest coast, a placed point or a typed length", () => {
    expect(plan({})).toMatchObject({ gridKm: 10, gridFrom: "shore", exports: 1 });
    expect(plan({ grid: { at: { x: 3000, y: 3500 } } })).toMatchObject({ gridKm: 5, gridFrom: "map" });
    expect(plan({ grid: { km: 42 } })).toMatchObject({ gridKm: 42, gridFrom: "typed", grid: null });
    expect(plan({}, false)).toMatchObject({ gridKm: 0, gridFrom: null, exports: 0 });
  });
  it("runs the circuits to the coast when the substation stands there", () => {
    expect(plan({ onShore: true, substation: null })).toMatchObject({ substation: shore, auto: true, gridKm: 0, exports: 0 });
  });
  it("needs a turbine", () => expect(planCables([], 120, 3000, choice, { atSea: false, shore: null })).toBeNull());
});

describe("nearest shore", () => {
  const island: [number, number][] = [[100, 10], [101, 10], [101, 11], [100, 11], [100, 10]];
  it("tells land from sea", () => {
    expect(findShore([island], { lat: 10.5, lon: 100.1 })).toMatchObject({ onLand: true });
    const sea = findShore([island], { lat: 10.5, lon: 99 });
    expect(sea.onLand).toBe(false);
    expect(sea.shore).toEqual({ lat: 10.5, lng: 100 });
    expect(sea.shoreKm).toBeCloseTo(111.2 * Math.cos((10.5 * Math.PI) / 180), 6);
  });
});
