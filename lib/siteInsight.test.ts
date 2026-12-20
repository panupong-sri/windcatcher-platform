import { describe, expect, it } from "vitest";
import { calmDays, clockInsight, energyText, mainDirection, monthInsight, monthStats, siteSummary, wakeSummary } from "./siteInsight";
import type { PowerYear, SimulateResponse, SiteDetails, WindYear } from "./types";

const fill = (n: number, v: number) => Array<number>(n).fill(v);
const turbine = (label: string, capacityFactorPct: number, chosen = false) => ({ label, capacityFactorPct, chosen, aepGwh: 1, ratedKw: 1000, hubHeightM: 80 });

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** 6 m/s from the NE, but 9 m/s from the SW in July and 3 m/s in April. */
const speed = (m: number) => (m === 6 ? 9 : m === 3 ? 3 : 6);
const WIND: WindYear = {
  daily: [0, 1].map((y) => ({ ws: fill(365, 6).map((v, d) => (y === 1 && d === 190 ? 14.2 : v)), wd: fill(365, 45) })),
  speedBands: [4, 8, 12],
  rosePct: DAYS.map((_, m) => fill(16, 0).map((_, s) => (s === (m === 6 ? 10 : 2) ? [10, 30, 0, 0] : [4, 0, 0, 0]))),
  yearRosePct: fill(16, 4).map((v, s) => (s === 2 ? 40 : v)),
  hourWs: DAYS.map((_, m) => fill(24, speed(m))),
  hourLowWs: DAYS.map((_, m) => fill(24, speed(m) - 2)),
  hourHighWs: DAYS.map((_, m) => fill(24, speed(m) + 2)),
  yearHourWs: fill(24, 6),
};
const MONTH = [24, 24, 24, 12, 24, 24, 48, 24, 24, 24, 24, 24];
const power = (changes: Partial<PowerYear> = {}): PowerYear => ({
  hourKw: MONTH.map((v, m) => fill(24, (v * 1000) / 24 / DAYS[m])),
  monthlyMwh: [MONTH.map((v) => v * 0.9), MONTH.map((v) => v * 1.1)],
  lossPct: fill(12, 0),
  dailyKw: [fill(365, 500), fill(365, 500)],
  ...changes,
});

function details(farm: Partial<PowerYear> = {}): SiteDetails {
  return {
    years: [2021, 2022],
    utcOffsetH: 7,
    energyScale: 1,
    wind: WIND,
    farm: power(farm),
    turbines: [],
    duration: { powerKw: fill(101, 500), calmHours: 0, stormHours: 0, partHours: 8760, fullHours: 0 },
    comparison: [turbine("Low-wind 3.35 MW (generic)", 30), turbine("Vestas V80 — 2.0 MW", 12.34, true)],
  };
}

describe("siteSummary", () => {
  it("names the months, hours and the better turbine", () => {
    const [months, hours, calm, fit] = siteSummary(details(), 1000);
    expect(months).toBe("July is the strongest month with 48 MWh in an average year, and April the weakest with 12 MWh.");
    expect(hours).toContain("hardly matters: night (18:00 to 06:00) brings 50%");
    expect(calm).toBe("No day averaged below 5% of full power.");
    expect(fit).toBe("The Low-wind 3.35 MW has the highest capacity factor here, 30.0%, against 12.3% for the Vestas V80.");
  });

  it("finds the best hours across midnight", () => {
    const day = fill(24, 1).map((v, h) => (h >= 22 || h < 2 ? 5 : v));
    expect(siteSummary(details({ hourKw: fill(12, 0).map(() => day) }), 1000)[1]).toContain("best hours are 22:00 to 02:00");
  });

  it("says so when there is no energy", () => {
    expect(siteSummary(details({ monthlyMwh: [fill(12, 0)] }), 1000)).toHaveLength(1);
  });
});

it("counts a calm run over New Year", () => {
  const a = fill(365, 500).map((v, i) => (i >= 363 ? 10 : v));
  const b = fill(365, 500).map((v, i) => (i < 3 ? 10 : v));
  expect(calmDays(power({ dailyKw: [a, b] }), [2021, 2022], 1000)).toEqual({ perYear: 2.5, longest: { days: 5, start: "30 Dec 2021" } });
});

it("gives each month's range and the seasonal directions", () => {
  expect(monthStats(power().monthlyMwh)[6]).toEqual({ mean: 48, low: 48 * 0.9, high: 48 * 1.1 });
  expect(monthInsight(WIND, 6)).toBe("9.0 m/s on average, 50% above the whole year. 48% of hours blow from around SW. Over the whole year NE is most common.");
  expect(monthInsight(WIND, 0)).toBe("6.0 m/s on average, about the same as the whole year. 48% of hours blow from around NE.");
  expect(clockInsight(WIND, [2021, 2022])).toBe("July is the windiest month at 9.0 m/s on average, and April the calmest at 3.0 m/s. The windiest day was 10 Jul 2022, at 14.2 m/s.");
  expect(clockInsight({ ...WIND, hourWs: fill(12, 0).map(() => fill(24, 5)) }, [2021, 2022])).toContain("hardly changes with the season");
});

it("picks a readable energy unit", () => {
  expect(energyText(6896, 32900)).toBe("6.9 GWh");
  expect([23440, 2340.4, 23.44, 0.234, 0.0012, 0].map((v) => energyText(v))).toEqual(["23.4 GWh", "2,340 MWh", "23.4 MWh", "234 kWh", "1.2 kWh", "0 MWh"]);
});

describe("wakes", () => {
  // Most energy comes from 270 degrees, most loss from around north.
  const bars = Array.from({ length: 72 }, (_, i) => ({ wdDeg: i * 5, aepGwh: i === 54 ? 50 : 0.5, lostGwh: i <= 1 || i >= 70 ? 2 : 0 }));
  const turbine = (id: number, wakeLossPct: number) => ({ id, x: id * 500, y: 0, aepGwh: 5, aepNoWakeGwh: 5.5, wakeLossPct });
  const result = { farmAepGwh: 92, farmAepNoWakeGwh: 100, wakeLossPct: 8, aepByWd: bars, perTurbine: [turbine(0, 3), turbine(1, 12.4), turbine(2, 8)] } as SimulateResponse;

  it("finds directions across north", () => {
    const { wdDeg, share } = mainDirection(bars, (b) => b.lostGwh);
    expect(Math.min(wdDeg, 360 - wdDeg)).toBeLessThanOrEqual(15);
    expect(share).toBeCloseTo(1);
  });

  it("says what wakes cost, where and when", () => {
    expect(wakeSummary(result, fill(12, 8).map((v, m) => (m === 9 ? 18 : m === 11 ? 4 : v)))).toEqual([
      expect.stringMatching(/^Wakes take 8\.0% of the energy, 8,000 MWh a year\. Wind from around N(NW|NE)? causes 100% of that\.$/),
      "Turbine 1 loses the most, 12.4%, and turbine 0 the least, 3.0%.",
      "Wake loss changes with the season, from 4.0% in December to 18.0% in October.",
    ]);
    expect(wakeSummary(result, fill(12, 8))).toHaveLength(2);
    expect(wakeSummary({ ...result, wakeLossPct: 0.01 }, fill(12, 0))[0]).toContain("hardly disturb");
    expect(wakeSummary({ ...result, perTurbine: [turbine(0, 0)] }, fill(12, 0))).toEqual([]);
  });
});
