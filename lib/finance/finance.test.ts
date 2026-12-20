import { describe, expect, it } from "vitest";
import { planCables, referenceRouteKm, type CablePlan } from "@/lib/cables";
import { DEFAULT_GOAL, capexOf } from "@/lib/optimizer";
import { NREL_DEPTH, STARTS } from "@/lib/siteType";
import { breakEvenPrice, calculate, defaultTerms, irr, npv, swings, type Project } from "./cashflow";
import { CAPEX_PARTS, capexSheet, farmDesign, OPEX_PARTS, opexSheet } from "./costs";
import { financeInsights } from "./insights";
import { money } from "./money";

const spec = { ratedKw: 3000, rotorDiameterM: 120, hubHeightM: 100, cutInMs: 3, ratedMs: 12, cutOutMs: 25 };
const row = (n: number, d: number) => Array.from({ length: n }, (_, i) => ({ x: i * d * 120, y: 0 }));
const plan = (n: number, d: number, km = 0, onShore = false, depthM: number | null = null): CablePlan =>
  planCables(row(n, d), 120, 3000, { substation: null, onShore, grid: { km }, maxMw: 30 }, { atSea: depthM !== null, shore: null })!;
const farm = (n: number, d: number, cables = plan(n, d), depthM: number | null = null) =>
  farmDesign("T", spec, row(n, d), { farmAepGwh: 9 * n, wakeLossPct: 5, landKm2: (n * (7 * 120) ** 2) / 1e6 }, cables, depthM);
/** A farm whose cables are as long as the reference. */
const usualFarm = (depthM: number | null = null, gridKm = 0, exports = 0) =>
  farm(10, 7, { ...plan(10, 7), km: referenceRouteKm(10, 120), gridKm, exports }, depthM);
const SEA = { ...DEFAULT_GOAL, capex: STARTS.sea.capex, om: STARTS.sea.om };

/** A bare project: no losses, tax, inflation or loan; 1 baht is 1 dollar. */
const bare: Project = {
  losses: 0, ageing: 0, uncertainty: 10, level: 50, price: 1, priceRise: 0, fund: 0, fx: 1, inflation: 0, discount: 10, life: 2,
  tax: 0, holiday: 0, writeOff: 2, loan: 0, loanRate: 0, loanYears: 1, aepGwh: 0.001, capex: 1000, opex: 0,
};
const real: Project = { ...defaultTerms(DEFAULT_GOAL), aepGwh: 90, capex: 31e6, opex: 1.14e6 };

describe("cost sheets", () => {
  const sum = (parts: { perKw: number }[]) => parts.reduce((s, p) => s + p.perKw, 0);
  it("split NREL's totals", () => {
    expect(sum(CAPEX_PARTS.land)).toBe(1968);
    expect(sum(CAPEX_PARTS.fixed)).toBe(5411);
    // NREL's own rounding.
    expect(Math.abs(sum(CAPEX_PARTS.floating) - 7349)).toBeLessThanOrEqual(3);
    expect(sum(OPEX_PARTS.land)).toBe(DEFAULT_GOAL.om);
    expect(sum(OPEX_PARTS.fixed)).toBe(135);
    expect(Math.abs(sum(OPEX_PARTS.floating) - 108)).toBeLessThanOrEqual(1);
  });
  it("never share a line between building and running", () => {
    for (const t of ["land", "fixed", "floating"] as const) {
      const ids = [...CAPEX_PARTS[t], ...OPEX_PARTS[t]].map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
  it("add up to the farm page's cost for a farm on land at the reference", () => {
    const f = usualFarm();
    expect(f.roadKm).toBeCloseTo(referenceRouteKm(10, 120), 9);
    expect(capexSheet(f, DEFAULT_GOAL).total / 30000).toBeCloseTo(capexOf(spec, DEFAULT_GOAL), 6);
    expect(opexSheet(f, DEFAULT_GOAL).total / 30000).toBeCloseTo(DEFAULT_GOAL.om, 6);
  });
  it("add up to IRENA's cost at sea at NREL's depth and distance", () => {
    // NREL's cable per MW for a farm of 30 MW: 600 MW share 2 cables of 50 km.
    const f = usualFarm(NREL_DEPTH, 5, 1);
    expect(capexSheet(f, SEA).total / 30000).toBeCloseTo(2852, 6);
    expect(capexOf(spec, { ...SEA, depthM: NREL_DEPTH })).toBeCloseTo(2852, 6);
    expect(opexSheet(f, SEA).total / 30000).toBeCloseTo(102, 6);
    const deep = usualFarm(200, 3.6, 1);
    expect(capexSheet(deep, SEA).total / 30000).toBeCloseTo((2852 * 7349) / 5411, 6);
    expect(opexSheet(deep, SEA).total / 30000).toBeCloseTo((102 * 108) / 135, 6);
  });
  it("cost more at sea when deeper or farther, as on the farm page", () => {
    const total = (depth: number, km: number) => capexSheet(usualFarm(depth, km, 1), SEA).total;
    expect(total(50, 5)).toBeGreaterThan(total(34, 5));
    expect(total(10, 5)).toBeLessThan(total(34, 5));
    expect(total(34, 20)).toBeGreaterThan(total(34, 5));
    for (const depth of [5, 20, 45, 60]) expect(total(depth, 5) / 30000).toBeCloseTo(capexOf(spec, { ...SEA, depthM: depth }), 6);
  });
  it("leave out the platform and export cable when the substation is on the coast", () => {
    const ids = (onShore: boolean) => capexSheet(farm(10, 7, plan(10, 7, 4, onShore, 12), 12), SEA).lines.map((l) => l.id);
    expect(ids(false)).toContain("export");
    expect(ids(false)).not.toContain("gridLine");
    expect(ids(true)).not.toContain("export");
    expect(ids(true)).toContain("gridLine");
    const cost = (onShore: boolean) => capexSheet(farm(10, 7, plan(10, 7, 4, onShore, 12), 12), SEA).lines.find((l) => l.id === "substation")!.cost;
    expect(cost(true)).toBeLessThan(cost(false));
  });
  it("cost more when the farm is wider, and follow the user's numbers", () => {
    const usual = capexSheet(farm(10, 7), DEFAULT_GOAL).total;
    expect(capexSheet(farm(10, 10), DEFAULT_GOAL).total).toBeGreaterThan(usual);
    const own = capexSheet(farm(10, 7, plan(10, 7, 5)), DEFAULT_GOAL, { tower: 1 });
    expect(own.lines.find((l) => l.id === "tower")).toMatchObject({ cost: 10, own: true });
    expect(own.lines.at(-1)!.cost).toBe(750_000);
  });
});

describe("cash flow", () => {
  it("matches a two-year case worked by hand", () => {
    const r = calculate(bare);
    expect(r.years.map((y) => y.project)).toEqual([1000, 1000]);
    expect(r.npv).toBeCloseTo(-1000 + 1000 / 1.1 + 1000 / 1.21, 8);
    expect(r.payback).toBeCloseTo(1, 8);
    expect(r.lcoe).toBeCloseTo(1000 / (1000 / 1.1 + 1000 / 1.21), 8);
  });
  it("taxes profit after the holiday and after earlier losses", () => {
    // Earns 1000 a year, writes off 500: profit 500, tax 100.
    expect(calculate({ ...bare, tax: 20 }).years.map((y) => y.tax)).toEqual([100, 100]);
    expect(calculate({ ...bare, tax: 20, holiday: 1 }).years.map((y) => y.tax)).toEqual([0, 100]);
    // Writes off 3000 in year 1: a loss of 2000 leaves nothing to tax until year 4.
    const late = calculate({ ...bare, capex: 3000, writeOff: 1, tax: 20, life: 4 });
    expect(late.years.map((y) => y.tax)).toEqual([0, 0, 0, 200]);
  });
  it("repays the loan in equal payments", () => {
    const r = calculate({ ...bare, loan: 50, loanRate: 10, loanYears: 2 });
    const due = 500 / (1 / 1.1 + 1 / 1.21);
    expect(r.years[0].interest).toBeCloseTo(50, 8);
    expect(r.years[0].interest + r.years[0].repaid).toBeCloseTo(due, 8);
    expect(r.years[0].repaid + r.years[1].repaid).toBeCloseTo(500, 8);
    expect(r.minCover).toBeCloseTo(1000 / due, 8);
    const free = calculate({ ...bare, loan: 50, loanRate: 0, loanYears: 2 });
    expect(free.years.map((y) => y.repaid)).toEqual([250, 250]);
  });
  it("gives owners the project's return without a loan", () => {
    const r = calculate({ ...real, loan: 0 });
    expect(r.ownerIrr).toBeCloseTo(r.irr!, 12);
    expect(r.minCover).toBeNull();
  });
  it("finds the price that just reaches the wanted return", () => {
    const price = breakEvenPrice(real)!;
    const r = calculate({ ...real, price });
    expect(r.npv / real.capex).toBeCloseTo(0, 9);
    expect(r.irr! * 100).toBeCloseTo(real.discount, 6);
  });
  it("lowers the energy for a cautious estimate", () => {
    expect(calculate({ ...real, level: 90 }).firstGwh / calculate(real).firstGwh).toBeCloseTo(1 - 0.12816, 9);
  });
});

describe("irr", () => {
  it("solves known cases", () => {
    expect(irr([-1000, 1100])).toBeCloseTo(0.1, 10);
    expect(irr([-1000, 300, 300, 300, 300, 300])).toBeCloseTo(0.152382, 6);
    expect(irr([-1000, 400, 400])).toBeLessThan(0);
    const flows = [-5, 40, 90];
    expect(npv(irr(flows)!, flows)).toBeCloseTo(0, 6);
  });
  it("has no answer when money never comes back", () => {
    expect(irr([-1000, -10, -10])).toBeNull();
    expect(irr([100, 10])).toBeNull();
  });
});

describe("insights", () => {
  it("rank what matters and stay free of broken numbers", () => {
    for (const p of [real, { ...real, aepGwh: 20 }, { ...real, loan: 0 }, { ...real, price: 0.01 }, { ...real, price: 6 }]) {
      const text = financeInsights(p, calculate(p), capexSheet(farm(10, 7), DEFAULT_GOAL), swings(p)).join(" ");
      expect(text).not.toMatch(/NaN|undefined|Infinity|null/);
    }
    expect(["price", "aepGwh"]).toContain(swings(real)[0].id);
  });
  it("shortens money", () => {
    expect(money(31.23e6, "USD", 34)).toBe("$31.2M");
    expect(money(31.23e6, "THB", 34)).toBe("฿1.06B");
    expect(money(-1500, "USD", 34)).toBe("−$2k");
  });
});
