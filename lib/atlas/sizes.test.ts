import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MODELS, type Rose } from "./layout";
import { BUDGET, budgetInsight, compare, costsOf, kwhCost, kwhInsight, mwFor, perBudget, sizeInsight, whyInsight, type SizeFile, type SizeId } from "./sizes";
import type { TurbineFile } from "./wind";

const read = (n: string) => JSON.parse(readFileSync(join(__dirname, "../../public/atlas", n), "utf8"));
const sizes = read("sizes.json") as SizeFile;
const curves = read("turbines.json") as TurbineFile;
const roses = (read("roses.json") as Rose[]).filter((r) => r.at100);
const same = (v: number): Record<SizeId, number> => ({ DTU10MW: v, LOWWIND: v, V80: v, V52: v });
const order = (v: number[]) => v.map((_, i) => i).sort((a, b) => v[b] - v[a]);

describe("one big or many small", () => {
  for (const rose of roses)
    for (const mw of [10, 40])
      for (const density of sizes.densities)
        for (const tower of ["own", "same"] as const)
          it(`${rose.id}, ${mw} MW at ${density} MW/km², ${tower} towers`, () => {
            for (const { id: model } of MODELS) {
              const rows = compare(sizes, curves, rose, { mw, density, tower, model });
              const v80 = rows.find((r) => r.id === "V80")!;
              for (const r of rows) {
                expect(r.why.tower + r.why.machine + r.why.wakes).toBeCloseTo(r.net - v80.net, 9);
                expect(r.net).toBeLessThanOrEqual(r.gross);
                if (tower === "same") expect(r.why.tower).toBeCloseTo(0, 9);
              }
              if (mw === 10) expect(rows[0].loss).toBe(0);
              expect(order(rows.map((r) => perBudget(r, mw, 1041)))).toEqual(order(rows.map((r) => r.net)));
              for (const cost of [same(1041), costsOf(rows, "size"), { ...same(1041), LOWWIND: 2541 }, { ...same(1041), V80: 541 }])
                for (const text of [sizeInsight(rows, "A"), whyInsight(rows, tower), budgetInsight(rows, mw, cost), kwhInsight(rows, mw, cost)]) {
                expect(text.length).toBeGreaterThan(60);
                expect(text).not.toMatch(/NaN|undefined|Infinity|-\d/);
              }
            }
          });

  it("keeps the main findings true", () => {
    const at = (rose: Rose, tower: "own" | "same") => compare(sizes, curves, rose, { mw: 40, density: 3, tower, model: "GCL" });
    const of = (rows: ReturnType<typeof at>, id: SizeId) => rows.find((r) => r.id === id)!;
    for (const rose of roses) {
      const own = at(rose, "own");
      expect(Math.max(...own.map((r) => r.net))).toBe(of(own, "LOWWIND").net);
      const level = at(rose, "same");
      const gross = (["DTU10MW", "V80", "V52"] as const).map((id) => of(level, id).gross);
      expect(Math.max(...gross) / Math.min(...gross)).toBeLessThan(1.1);
      expect(of(level, "DTU10MW").loss).toBeLessThan(of(level, "V52").loss);
    }
  });

  it("lets build cost change the answer", () => {
    const value = (place: string, basis: "size" | "same") => {
      const rows = compare(sizes, curves, roses.find((r) => r.id === place)!, { mw: 10, density: 5, tower: "own", model: "NOJ" });
      const cost = costsOf(rows, basis);
      const per = (id: SizeId) => perBudget(rows.find((r) => r.id === id)!, 10, cost[id]);
      return { big: per("DTU10MW") / per("V80"), low: per("LOWWIND") / per("V80"), cents: kwhCost(rows[0], 10, cost.DTU10MW) / kwhCost(rows.find((r) => r.id === "V80")!, 10, cost.V80), text: kwhInsight(rows, 10, cost) };
    };
    expect(value("hornsrev", "same").big).toBeGreaterThan(1);
    expect(value("hornsrev", "size").big).toBeLessThan(0.95);
    expect(value("hornsrev", "size").cents).toBeGreaterThan(1);
    expect(value("hornsrev", "size").text).toContain("Going bigger doesn't pay");
    expect(value("huaibong", "size").text).toContain("Big beats small");
    expect(value("huaibong", "same").text).toContain("42% more energy and costs about the same to build.");
    expect(value("huaibong", "size").big).toBeGreaterThan(1.1);
    for (const place of ["hornsrev", "huaibong"]) expect(value(place, "size").low).toBeGreaterThan(1.1);
  });

  it("keeps costs moved by hand", () => {
    const rows = compare(sizes, curves, roses[0], { mw: 10, density: 5, tower: "own", model: "NOJ" });
    expect(costsOf(rows, "same", { V80: 1501 })).toEqual({ ...same(1041), V80: 1501 });
  });

  it("prices a kWh the same for fixed power and fixed money", () => {
    const [r] = compare(sizes, curves, roses[0], { mw: 10, density: 5, tower: "own", model: "NOJ" });
    const yearly = 1201 / ((1 - 1.05 ** -25) / 0.05) + 38;
    expect(kwhCost(r, 10, 1201)).toBeCloseTo((yearly * 10_000 * 100) / (r.net * 1e6), 9);
    expect(kwhCost(r, 10, 1201)).toBeCloseTo((yearly * mwFor(1201) * 1000 * 100) / (perBudget(r, 10, 1201) * 1e6), 9);
    expect(mwFor(1201) * 1000 * 1201).toBeCloseTo(BUDGET, 3);
  });
});
