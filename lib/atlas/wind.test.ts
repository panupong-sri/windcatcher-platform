import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { atHeight, capacityFactor, energyMwh, gamma, HOURS, lowestHub, ratedKw, scaleFor, specificPower, year, type TurbineFile } from "./wind";
import { heightInsight, hoursInsight, rotorInsight, speedInsight } from "./windInsights";

const { ws, turbines }: TurbineFile = JSON.parse(readFileSync("public/atlas/turbines.json", "utf8"));
const v80 = turbines.find((t) => t.id === "V80")!;

it("computes gamma and the Weibull scale", () => {
  expect(gamma(5)).toBeCloseTo(24, 8);
  expect(gamma(1.5)).toBeCloseTo(Math.sqrt(Math.PI) / 2, 10);
  // With k = 1 the mean is the scale.
  expect(scaleFor(7, 1)).toBeCloseTo(7, 8);
});

it("splits the year without losing hours", () => {
  const slices = year(ws, v80, 7, 2);
  expect(slices.reduce((s, x) => s + x.hours, 0)).toBeCloseTo(HOURS, 0);
  expect(slices.reduce((s, x) => s + x.hours * x.ws, 0) / HOURS).toBeCloseTo(7, 1);
});

it("gives more energy with more wind, up to a point", () => {
  const cf = (m: number) => capacityFactor(ws, v80, m, 2);
  expect(cf(7)).toBeGreaterThan(cf(6));
  expect(cf(7) / cf(6)).toBeGreaterThan(cf(11) / cf(10));
  expect(cf(12)).toBeLessThan(100);
});

it("raises wind with height", () => {
  const wind = { mean: 6, k: 2, shear: 0.2 };
  expect(atHeight(wind, 100)).toBe(6);
  expect(atHeight(wind, 150)).toBeCloseTo(6.51, 2);
});

it("describes turbines", () => {
  expect(ratedKw(v80)).toBe(2000);
  expect(specificPower(v80)).toBeCloseTo(398, 0);
  expect(turbines.map(lowestHub)).toEqual([60, 50, 85, 110]);
});

describe("insights", () => {
  it("finds the hours that carry half the energy", () => {
    const slice = (u: number, hours: number, mwh: number) => ({ ws: u, hours, mwh, powerKw: 0 });
    expect(hoursInsight([slice(5, 7008, 40), slice(10, 1752, 60)])).toContain("above 10 m/s, which blows only 20% of the time");
  });
  it("compares one more m/s with a windy site, unless this is one", () => {
    expect(speedInsight(ws, v80, 5, 2)).toContain("Weak-wind sites gain most");
    expect(speedInsight(ws, v80, 9.5, 2)).toContain("adds less and less");
  });
  it("favours the big rotor", () => {
    expect(rotorInsight(ws, turbines, 5.2, 2.4)).toMatch(/Low-wind 3.35 MW.* reaches 2\d% against 1\d%/);
  });
  it("links height gains to shear", () => {
    expect(heightInsight(ws, v80, { mean: 5, k: 2, shear: 0.22 }, 80, 120)).toContain("Over open sea");
    expect(heightInsight(ws, v80, { mean: 9, k: 2, shear: 0.09 }, 80, 120)).toContain("buys little");
    expect(energyMwh(year(ws, v80, 5, 2))).toBeGreaterThan(0);
  });
});
