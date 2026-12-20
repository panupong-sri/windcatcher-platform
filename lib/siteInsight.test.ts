import { describe, expect, it } from "vitest";
import { calmDays, directionInsight, energyText, monthStats, siteSummary } from "./siteInsight";
import type { SiteDetails } from "./types";

const fill = (n: number, v: number) => Array<number>(n).fill(v);
const year = (kw: number[]) => ({ ws: fill(365, 5), wd: fill(365, 90), powerKw: kw });
const turbine = (label: string, capacityFactorPct: number, chosen = false) => ({ label, capacityFactorPct, chosen, aepGwh: 1, ratedKw: 1000, hubHeightM: 80 });

function details(changes: Partial<SiteDetails> = {}): SiteDetails {
  const month = [24, 24, 24, 12, 24, 24, 48, 24, 24, 24, 24, 24];
  return {
    years: [2021, 2022],
    utcOffsetH: 7,
    energyScale: 1,
    monthHourMwh: month.map((v) => fill(24, v / 24)),
    monthlyMwh: [month.map((v) => v * 0.9), month.map((v) => v * 1.1)],
    dirByMonthPct: month.map((_, m) => fill(16, 4).map((v, s) => (s === (m === 6 ? 10 : 2) ? 40 : v))),
    daily: [year(fill(365, 500)), year(fill(365, 500))],
    duration: { powerKw: fill(101, 500), calmHours: 0, stormHours: 0, partHours: 8760, fullHours: 0 },
    comparison: [turbine("Low-wind 3.35 MW (generic)", 30), turbine("Vestas V80 — 2.0 MW", 12.34, true)],
    ...changes,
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
    expect(siteSummary(details({ monthHourMwh: fill(12, 0).map(() => day) }), 1000)[1]).toContain("best hours are 22:00 to 02:00");
  });

  it("says so when there is no energy", () => {
    expect(siteSummary(details({ monthlyMwh: [fill(12, 0)] }), 1000)).toHaveLength(1);
  });
});

it("counts a calm run over New Year", () => {
  const a = fill(365, 500).map((v, i) => (i >= 363 ? 10 : v));
  const b = fill(365, 500).map((v, i) => (i < 3 ? 10 : v));
  const d = details({ daily: [year(a), year(b)] });
  expect(calmDays(d, 1000)).toEqual({ perYear: 2.5, longest: { days: 5, start: "30 Dec 2021" } });
});

it("gives each month's range and the seasonal directions", () => {
  expect(monthStats(details().monthlyMwh)[6]).toEqual({ mean: 48, low: 48 * 0.9, high: 48 * 1.1 });
  expect(directionInsight(details())).toBe(
    "The most common wind direction is SW in July (40% of hours), the strongest month, and NE in April (40% of hours), the weakest."
  );
});

it("picks a readable energy unit", () => {
  expect([2340.4, 23.44, 0.234, 0.0012, 0].map(energyText)).toEqual(["2,340 MWh", "23.4 MWh", "234 kWh", "1.2 kWh", "0 MWh"]);
});
