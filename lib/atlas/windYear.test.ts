import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { capacityFactor, atHeight, HIGHEST_HUB, lowestHub, type TurbineFile, type Wind } from "./wind";
import { clockInsight, dailyMeans, dayLabel, labOutput, labSpeeds, monthCurves, ridgeInsight, smooth, unpackHours, type HoursFile } from "./windYear";

const read = (n: string) => JSON.parse(readFileSync(join(__dirname, "../../public/atlas", n), "utf8"));
const { years, sites } = unpackHours(read("hours.json") as HoursFile);
const { ws, turbines } = read("turbines.json") as TurbineFile;
const [huaibong, hornsrev] = sites;
const v80 = turbines.find((t) => t.id === "V80")!;
const mean = (v: ArrayLike<number>) => Array.from(v).reduce((a, b) => a + b, 0) / v.length;
const own = (s: typeof huaibong): Wind => ({ mean: mean(s.speeds), k: s.k, shear: 0.2 });

describe("hours moved to the sliders", () => {
  it("stay the same for the site's own wind, and scale with the average", () => {
    const wind = own(huaibong);
    const same = labSpeeds(huaibong, wind);
    const double = labSpeeds(huaibong, { ...wind, mean: wind.mean * 2 });
    for (const i of [0, 5000, 20000]) {
      expect(same[i]).toBeCloseTo(huaibong.speeds[i], 3);
      expect(double[i]).toBeCloseTo(huaibong.speeds[i] * 2, 3);
    }
  });

  it("keep the chosen average when steadiness changes", () => {
    const speeds = labSpeeds(huaibong, { mean: 7, k: 1.6, shear: 0.2 });
    expect(mean(speeds)).toBeCloseTo(7, 2);
    const spread = (v: Float32Array) => {
      const m = mean(v);
      return Math.sqrt(mean(v.map((x) => (x - m) ** 2)));
    };
    expect(spread(speeds) / 7).toBeGreaterThan(spread(huaibong.speeds) / mean(huaibong.speeds));
  });

  it("agree with the lab's capacity factor", () => {
    for (const site of sites)
      for (const t of turbines) {
        const wind = own(site);
        expect(Math.abs(mean(labOutput(site, wind, 120, ws, t)) - capacityFactor(ws, t, atHeight(wind, 120), wind.k))).toBeLessThan(2);
      }
  });

  it("match sums made separately in Python", () => {
    const hb = monthCurves(labOutput(huaibong, own(huaibong), 100, ws, v80)).map(mean);
    [22, 17, 9, 8, 9, 14, 15, 14, 6, 12, 20, 30].forEach((v, m) => expect(Math.abs(hb[m] - v)).toBeLessThan(1));
    const hr = monthCurves(labOutput(hornsrev, own(hornsrev), 100, ws, v80)).map(mean);
    [63, 71, 54, 48, 46, 32, 48, 39, 46, 67, 64, 65].forEach((v, m) => expect(Math.abs(hr[m] - v)).toBeLessThan(1));
  });

  it("give full sentences at the ends of every slider", () => {
    for (const site of sites)
      for (const t of turbines)
        for (const m of [3, 12])
          for (const k of [1.4, 3.4])
            for (const [hub, shear] of [[lowestHub(t), 0.35], [HIGHEST_HUB, 0.05]]) {
              const out = labOutput(site, { mean: m, k, shear }, hub, ws, t);
              expect(Math.min(...out.slice(0, 9000))).toBeGreaterThanOrEqual(0);
              expect(Math.max(...out.slice(0, 9000))).toBeLessThanOrEqual(100.01);
              expect(ridgeInsight(monthCurves(out))).not.toMatch(/NaN|undefined|Infinity/);
              expect(clockInsight(dailyMeans(out, 0), years[0])).not.toMatch(/NaN|undefined|Infinity/);
            }
  });
});

describe("the calendar", () => {
  it("names days and smooths round the new year", () => {
    expect([dayLabel(0), dayLabel(59), dayLabel(364)]).toEqual(["1 Jan", "1 Mar", "31 Dec"]);
    const spike = Array.from({ length: 365 }, (_, d) => (d === 0 ? 21 : 0));
    expect(smooth(spike, 21)[360]).toBeCloseTo(1);
    expect(smooth(spike, 21)[20]).toBe(0);
  });

  it("counts calm days", () => {
    const days = Array.from({ length: 365 }, (_, d) => (d >= 10 && d < 14 ? 1 : 50));
    expect(clockInsight(days, 2021)).toContain("4 days averaged below 5% of full power, at most 4 in a row");
    expect(clockInsight(days.map(() => 50), 2021)).toContain("no day");
  });
});
