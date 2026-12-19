import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compass, decode, density, extremes, freeEnergy, turnCurve, turned, wakeField, wakeRose, type Case, type Rose } from "./layout";
import { modelInsight, rankInsight, roseInsight, spacingInsight, turnInsight } from "./layoutInsights";

const read = (name: string) => JSON.parse(readFileSync(`public/atlas/${name}`, "utf8"));
const farm = decode(read("layouts.json"));
const roses: Rose[] = read("roses.json");
const rose = (id: string) => roses.find((r) => r.id === id)!;
const square: Case = { layout: "square", spacing: 5, model: "NOJ" };
const sum = (a: ArrayLike<number>) => Array.from(a).reduce((x, y) => x + y, 0);

describe("turnCurve", () => {
  const curve = (id: string, which = square) => turnCurve(farm, freeEnergy(farm, rose(id)), which);

  it("repeats every 90° for a square grid", () => {
    const c = curve("monsoon");
    for (let t = 0; t < 90; t++) expect(c[t + 90]).toBeCloseTo(c[t], 0);
  });
  it("hardly changes with the angle in even wind, and does in two monsoons", () => {
    const range = (c: number[]) => Math.max(...c) - Math.min(...c);
    expect(range(curve("even"))).toBeLessThan(0.1);
    expect(range(curve("monsoon"))).toBeGreaterThan(3);
  });
  it("loses less with more space", () => {
    expect(curve("huaibong", { ...square, spacing: 9 })[0]).toBeLessThan(curve("huaibong")[0]);
  });
  it("loses least when a single row faces the wind", () => {
    const c = curve("monsoon", { ...square, layout: "row" });
    const { best, worst } = extremes(c);
    // Rows start east to west, along the easterly wind of this rose.
    expect(Math.min(worst, 180 - worst)).toBeLessThan(15);
    expect(Math.abs(best - 90)).toBeLessThan(45);
    expect(c[90]).toBeLessThan(c[worst] / 4);
  });
});

it("wakeRose adds up to the same loss as turnCurve", () => {
  const free = freeEnergy(farm, rose("huaibong"));
  const petals = wakeRose(farm, free, 16, square, 33);
  expect(sum(petals.map((p) => p.free))).toBeCloseTo(sum(free), 6);
  expect((100 * sum(petals.map((p) => p.lost))) / sum(free)).toBeCloseTo(turnCurve(farm, free, square)[33], 6);
});

it("turns the farm clockwise", () => {
  const [x, y] = turned(farm, "row", 1, 90)[15];
  expect(x).toBeCloseTo(0, 6);
  expect(y).toBeCloseTo(-7.5, 6);
});

it("draws the wake downwind only", () => {
  const speedLost = wakeField(farm, "NOJ", [[0, 0]], 270);
  expect(speedLost(5, 0)).toBeCloseTo(0.138, 2);
  expect(speedLost(-5, 0)).toBe(0);
  expect(speedLost(5, 6)).toBe(0);
});

it("gives density and compass names", () => {
  expect(density(farm, 5)).toBeCloseTo(12.5, 6);
  expect(compass(67.5)).toBe("ENE");
  expect(compass(355)).toBe("N");
});

describe("insights", () => {
  it("reports the gain of turning, or that there is none", () => {
    const curve = Array.from({ length: 180 }, (_, i) => (i === 30 ? 5 : i === 80 ? 11 : 8));
    expect(turnInsight(curve, 50)).toBe(
      "The same turbines on the same land lose 11.0% turned 80° and 5.0% turned 30°. That is worth 3.0 GWh a year.",
    );
    expect(turnInsight(Array(180).fill(7), 50)).toContain("changes almost nothing");
  });
  it("says whether models agree on the angle", () => {
    const at = (b: number) => Array.from({ length: 180 }, (_, i) => Math.min(10, 5 + Math.abs(i - b) / 2));
    expect(modelInsight([at(30), at(31)], 0)).toContain("agree on the angle");
    expect(modelInsight([at(30), at(60)], 0)).toContain("disagree on the best angle");
  });
  it("compares turning with spacing", () => {
    expect(spacingInsight([3, 5, 7], [20, 10, 6], [15, 6, 4], 5)).toContain("7 diameters, or 2.0 times the land");
    expect(spacingInsight([3, 5, 7], [20, 10, 8], [15, 6, 4], 5)).toContain("No spacing up to 7");
    expect(spacingInsight([3, 5, 7], [20, 6, 4], [15, 6, 4], 5)).toContain("Turning would gain little");
  });
  it("names the direction that costs most", () => {
    const petals = Array.from({ length: 16 }, (_, i) => ({ dirDeg: i * 22.5, free: 1, lost: i === 4 ? 0.5 : 0.01 }));
    expect(roseInsight(petals)).toMatch(/^Wind from E brings 6%/);
    expect(roseInsight(petals.map((p, i) => ({ ...p, lost: i % 8 === 4 ? 0.5 : 0.01 })))).toMatch(/^Wind from E and W brings 13%/);
    expect(roseInsight(petals.map((p) => ({ ...p, lost: 0.1 })))).toContain("No single direction");
  });
  it("compares layouts", () => {
    const even = (["square", "staggered", "stretched", "row"] as const).map((layout) => ({ layout, best: 7, worst: 7.1, now: 7 }));
    const here = even.map((r) => (r.layout === "stretched" ? { ...r, worst: 15 } : r));
    expect(rankInsight(here, even)).toContain("stretched layout ranges from 7.0% to 15.0%");
  });
});
