import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dailyInsight, hourly, nightShare, peakHours, type Daily, type DailyPlace } from "./daily";

const hours = (f: (h: number) => number) => Array.from({ length: 24 }, (_, h) => f(h));
const year = (day: number[]) => Array.from({ length: 12 }, () => day);
const atNight = hours((h) => (h >= 18 || h < 6 ? 150 : 50));
const byDay = atNight.map((v) => 200 - v);
const flat = hours(() => 100);
const place = (energy: number[], ws10: number[], ws100: number[]): DailyPlace => ({ id: "a", name: "A", lat: 0, lon: 0, energy: year(energy), ws10, ws100 });

describe("day and night", () => {
  it("share out the energy", () => {
    expect(nightShare(year(atNight))).toBeCloseTo(75);
    expect(nightShare(year(byDay))).toBeCloseTo(25);
    expect(nightShare(year(flat))).toBeCloseTo(50);
  });

  it("find the best hours across midnight", () => {
    const { best, worst } = peakHours(hours((h) => ([22, 23, 0, 1].includes(h) ? 2 : h === 12 ? 0 : 1)));
    expect(best).toEqual({ start: 22, mean: 2 });
    expect(worst.mean).toBe(0.75);
  });

  it("say when there is no pattern, and when heights differ", () => {
    expect(dailyInsight(place(flat, flat, flat))).toContain("almost the same");
    expect(dailyInsight(place(atNight, byDay, atNight))).toContain("but at 100 m");
    expect(dailyInsight(place(atNight, atNight, atNight))).toContain("at about the same time");
  });
});

describe("the built file", () => {
  const { places } = JSON.parse(readFileSync(join(__dirname, "../../public/atlas/daily.json"), "utf8")) as Daily;
  const of = (id: string) => places.find((p) => p.id === id)!;

  it("averages 100% and gives full sentences", () => {
    for (const p of places) {
      expect(hourly(p.energy).reduce((a, b) => a + b) / 24).toBeCloseTo(100, 0);
      expect(dailyInsight(p)).not.toMatch(/NaN|undefined|Infinity/);
    }
  });

  it("has steady wind at sea and night wind on the plains", () => {
    expect(dailyInsight(of("hornsrev"))).toContain("almost the same");
    expect(nightShare(of("kansas").energy)).toBeGreaterThan(55);
    expect(dailyInsight(of("kansas"))).toContain("but at 100 m");
  });
});
