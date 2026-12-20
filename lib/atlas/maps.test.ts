import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { costFactor, DEFAULT_COSTS, IRENA_2024 } from "./lcoe";
import { latitudeInsight, latitudeShare, quantile, rankInsight, ranking, scatterInsight, share, worldInsight } from "./mapInsights";
import {
  areas, countryMeans, countryValue, delivered, histogram, LAYERS, layerValues, lcoeAt, ownerFactors, position, rowMeans, rowMonths, SEASON_CAP, seasonality, valueAt,
  type Finance, type Layer, type View, type World,
} from "./maps";

const ROOT = join(__dirname, "../../public/atlas");
const view: View = { land: "typical", turbine: "V80", costs: DEFAULT_COSTS };
const flat = Array.from({ length: 12 }, () => [100, 100, 100]);

const tiny: World = {
  built: "", west: 0, south: 59, step: 1,
  countries: [{ iso: "AAA", name: "A" }, { iso: "BBB", name: "B" }],
  cells: {
    owner: [0, 0, 1], row: [0, 1, 1], col: [0, 0, 5], ws: [5, 6, 7], wsTop: [6, 8, 9], rugged: [0, 0, 0], months: flat,
    cf: { V80: { typical: [10, 20, 30], top: [20, 30, 40] }, LOWWIND: { typical: [15, 30, 45], top: [30, 45, 55] } },
  },
};
const loans: Finance = { updated: "", extra: { AAA: 3 } };

describe("costs", () => {
  it("add up a small example by hand", () => {
    // $1,000 paid back over 2 years at 10%, plus $50 a year.
    const yearly = 1000 / (1 / 1.1 + 1 / 1.21) + 50;
    expect(costFactor({ capex: 1000, om: 50, rate: 10, life: 2, losses: 0 })).toBeCloseTo(yearly * 100, 6);
    expect(costFactor({ capex: 1000, om: 0, rate: 0, life: 25, losses: 0 })).toBeCloseTo(4000, 6);
    expect(costFactor(DEFAULT_COSTS, 2)).toBeCloseTo(costFactor({ ...DEFAULT_COSTS, rate: 7 }), 9);
  });

  it("land near IRENA's 2024 average for its average wind farm", () => {
    const ours = lcoeAt(costFactor(DEFAULT_COSTS), IRENA_2024.cf);
    expect(Math.abs(ours / IRENA_2024.lcoe - 1)).toBeLessThan(0.15);
  });
});

describe("map values", () => {
  it("take losses off once and leave gaps where financing is unknown", () => {
    expect(layerValues(tiny, "cf", view, [])[0]).toBeCloseTo(8.5, 5);
    const lcoe = layerValues(tiny, "lcoe", view, ownerFactors(DEFAULT_COSTS, [3, undefined], 2));
    expect(lcoe[0]).toBeCloseTo(lcoe[1] * 2, 4);
    expect(lcoe[2]).toBeNaN();
    expect(layerValues(tiny, "ws", { ...view, land: "top" }, [])[2]).toBe(9);
  });

  it("go from value to colour position and back", () => {
    for (const layer of ["cf", "lcoe"] as const) expect(valueAt(layer, position(layer, 5, [2, 10]), [2, 10])).toBeCloseTo(5, 9);
    expect(position("cf", 99, [0, 60])).toBe(1);
  });

  it("count land in the key, skipping unknown cells", () => {
    expect(histogram([1, 9, NaN], [1, 3, 5], "cf", [0, 10], 2)).toEqual([0.25, 0.75]);
  });

  it("average rows, months and countries by area", () => {
    expect(rowMeans(tiny, [10, 20, 40])).toEqual([10, 30]);
    expect(rowMonths(tiny, DEFAULT_COSTS)[0][1]).toBeCloseTo(delivered(25, DEFAULT_COSTS), 6);
    const [a, b] = countryMeans(tiny, loans);
    // The southern cell is slightly larger, so its lower value counts for more.
    expect(a.cf.V80.typical).toBeLessThan(15);
    expect(a.cf.V80.typical).toBeGreaterThan(14.8);
    expect([a.extra, b.extra]).toEqual([3, undefined]);
    expect(countryValue(b, "lcoe", view, b.extra)).toBeNaN();
  });

  it("cap seasonality where a month has no wind", () => {
    expect(seasonality(Array(12).fill(100))).toBe(1);
    expect(seasonality([0, ...Array(11).fill(100)])).toBe(SEASON_CAP);
  });
});

describe("statistics", () => {
  it("split wind into latitude and the rest", () => {
    const wind = (ws: number[]) => latitudeShare({ ...tiny, cells: { ...tiny.cells, row: [0, 0, 1, 1], col: [0, 1, 0, 1], ws } });
    expect(wind([4, 4, 8, 8])).toBeCloseTo(1);
    expect(wind([4, 8, 4, 8])).toBeCloseTo(0);
  });

  it("weigh by area", () => {
    expect(share([1, 5, NaN], [1, 3, 9], (v) => v > 2)).toBeCloseTo(0.75);
    expect(quantile([3, 1, 2], [1, 1, 8], 0.5)).toBe(2);
  });
});

describe("the built map", () => {
  const world = JSON.parse(readFileSync(join(ROOT, "world.json"), "utf8")) as World;
  const finance = JSON.parse(readFileSync(join(ROOT, "finance.json"), "utf8")) as Finance;
  const countries = countryMeans(world, finance);
  const weights = areas(world);

  it("gives a full sentence for every view", () => {
    for (const layer of Object.keys(LAYERS) as Layer[])
      for (const land of ["typical", "top"] as const)
        for (const turbine of ["V80", "LOWWIND"] as const)
          for (const financed of [false, true]) {
            const v: View = { land, turbine, costs: DEFAULT_COSTS };
            const values = layerValues(world, layer, v, ownerFactors(DEFAULT_COSTS, financed ? countries.map((c) => c.extra) : null, countries.length));
            for (const text of [worldInsight({ world, layer, view: v, values, weights, countries, financed }), rankInsight(countries, layer, v, financed)]) {
              expect(text.length).toBeGreaterThan(40);
              expect(text).not.toMatch(/NaN|undefined|Infinity/);
            }
          }
  });

  it("shows latitude explaining about half of the wind", () => {
    expect(latitudeShare(world)).toBeGreaterThan(0.4);
    expect(latitudeShare(world)).toBeLessThan(0.55);
    const months = rowMonths(world, DEFAULT_COSTS);
    expect(latitudeInsight(months[0].map((_, r) => world.south + r + 0.5), months, latitudeShare(world))).not.toMatch(/NaN|undefined/);
  });

  it("ranks windy countries above calm ones", () => {
    const order = ranking(countries, "ws", view, false).map((r) => r.country.iso);
    expect(order.indexOf("DNK")).toBeLessThan(order.indexOf("THA"));
    expect(order.indexOf("NZL")).toBeLessThan(order.indexOf("COD"));
  });

  it("shows what financing adds to windy countries", () => {
    const v: View = { land: "top", turbine: "LOWWIND", costs: DEFAULT_COSTS };
    const of = (iso: string) => countries.find((c) => c.iso === iso)!;
    const [thai, sudan] = [of("THA"), of("SDN")];
    // Worked out separately from the data files.
    expect(countryValue(thai, "cf", v, 0)).toBeCloseTo(19, -0.5);
    expect(countryValue(thai, "lcoe", v, thai.extra)).toBeCloseTo(7.3, 1);
    expect(countryValue(sudan, "lcoe", v, sudan.extra)).toBeCloseTo(7.8, 1);
    expect(countryValue(sudan, "lcoe", v, 0)).toBeCloseTo(2.9, 1);
    // With equal financing every country lies on one line.
    for (const c of countries) expect(countryValue(c, "lcoe", v, 0)).toBeCloseTo(lcoeAt(costFactor(DEFAULT_COSTS), countryValue(c, "cf", v, 0)), 9);
    expect(scatterInsight(countries, v)).toMatch(/Sudan|Thailand/);
    for (const land of ["typical", "top"] as const)
      for (const turbine of ["V80", "LOWWIND"] as const)
        for (const rate of [1, 5, 12]) {
          const text = scatterInsight(countries, { land, turbine, costs: { ...DEFAULT_COSTS, rate } });
          expect(text.length).toBeGreaterThan(60);
          expect(text).not.toMatch(/NaN|undefined|Infinity/);
        }
  });
});
