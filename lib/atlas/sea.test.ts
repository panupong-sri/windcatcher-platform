import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { costFactor, DEFAULT_COSTS } from "./lcoe";
import { lcoeAt } from "./maps";
import { bestShallow, depthInsight, hornsRevCheck, matchingCapex, nearestProvince, SEA_2024, SEA_CAPEX, seaEnding, seaInsight, shallow, spots, spotsInsight, unpackSea, windBins } from "./sea";
import { withMonths } from "./thailand";

const read = (n: string) => JSON.parse(readFileSync(`public/atlas/${n}`, "utf8"));
const sea = unpackSea(read("sea.json"));
const land = withMonths(read("thailand.json"));
const best = bestShallow(sea);
const province = nearestProvince(sea, best, land);
const at = (capex: number, turbine: "V80" | "LOWWIND" = "V80", costs = DEFAULT_COSTS) => spots(sea, province, turbine, costs, capex);

it("unpacks sensible cells", () => {
  const { ws, depth, km, row, cf } = sea.cells;
  expect(row.length).toBeGreaterThan(5000);
  for (const v of [ws, depth, km, cf.V80, cf.LOWWIND]) expect(v.length).toBe(row.length);
  expect(Math.max(...ws)).toBeLessThan(8);
  expect(Math.min(...ws)).toBeGreaterThan(2);
  expect(Math.max(...depth)).toBeGreaterThan(1000);
  expect(Math.max(...km)).toBeLessThanOrEqual(sea.reach);
});

it("finds the windiest water that fixed foundations can reach", () => {
  expect(sea.cells.depth[best]).toBeLessThanOrEqual(sea.fixed);
  expect(sea.cells.km[best]).toBeGreaterThanOrEqual(sea.near);
  expect(sea.cells.ws[best]).toBe(Math.max(...shallow(sea).map((i) => sea.cells.ws[i])));
});

it("counts every square once", () => {
  const total = windBins(sea).reduce((s, b) => s + b.fixed + b.deep, 0);
  expect(total).toBeCloseTo(sea.km2.reduce((a, b) => a + b, 0), 3);
});

it("prices the sea like IRENA does", () => {
  const ours = lcoeAt(costFactor({ ...DEFAULT_COSTS, capex: SEA_2024.capex, om: SEA_2024.om }), SEA_2024.cf);
  expect(Math.abs(ours - SEA_2024.lcoe)).toBeLessThan(0.6);
});

it("finds the build cost that matches the ridge", () => {
  const match = matchingCapex(at(SEA_2024.capex), DEFAULT_COSTS);
  const [ridge, gulf] = at(match);
  expect(gulf.cents).toBeCloseTo(ridge.cents, 6);
});

it("writes whole sentences", () => {
  const texts = [seaInsight(sea, land, province), depthInsight(sea)];
  for (const turbine of ["V80", "LOWWIND"] as const)
    for (const capex of [SEA_CAPEX.min, SEA_2024.capex])
      for (const costs of [DEFAULT_COSTS, { ...DEFAULT_COSTS, capex: 3001, om: 100 }]) {
        const list = at(capex, turbine, costs);
        texts.push(spotsInsight(list, costs), seaEnding(list, 306));
      }
  for (const t of texts) {
    expect(t).toMatch(/\.$/);
    expect(t).not.toMatch(/NaN|undefined|Infinity|-\d/);
  }
});

it("sets the model beside the real farm at Horns Rev", () => {
  const { real, cf } = sea.places.hornsrev;
  // A shorter tower makes less, and the model stays within 8 points of what the farm did.
  expect(real!.model).toBeLessThan(cf.V80);
  expect(Math.abs(real!.model * 0.85 - real!.cf)).toBeLessThan(8);
  expect(hornsRevCheck(sea, DEFAULT_COSTS)).toMatch(/averaged 41% .* gives 47%, so the model is optimistic/);
  expect(hornsRevCheck(sea, { ...DEFAULT_COSTS, losses: 25 })).toMatch(/about the same/);
});
