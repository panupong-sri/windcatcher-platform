import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildCost, COST, costInsight, sizeEffect } from "./turbineCost";
import type { TurbineFile } from "./wind";

const { turbines } = JSON.parse(readFileSync(join(__dirname, "../../public/atlas/turbines.json"), "utf8")) as TurbineFile;
const of = (id: string) => turbines.find((t) => t.id === id)!;

describe("build cost by turbine size", () => {
  it("follows the study at its own sizes", () => {
    for (const [mw, change] of [[1.5, 0.129], [2, 0.073], [2.5, 0], [3.5, -0.049], [5, 0.015], [6, 0.171], [10, 0.309]]) expect(sizeEffect(mw)).toBeCloseTo(change, 2);
    const sizes = Array.from({ length: 96 }, (_, i) => 0.5 + i / 10);
    expect(sizes.reduce((a, b) => (sizeEffect(b) < sizeEffect(a) ? b : a))).toBeCloseTo(3.5, 5);
  });

  it("carries on below the study and stops above it", () => {
    expect(sizeEffect(0.85)).toBeCloseTo(0.2, 2);
    expect(sizeEffect(10.04)).toBe(sizeEffect(10));
  });

  it("gives the costs the chapter starts with", () => {
    const own = (id: string) => buildCost(of(id), of(id).hubHeight);
    expect(["DTU10MW", "LOWWIND", "V80", "V52"].map(own)).toEqual([1201, 1021, 961, 1041]);
  });

  it("charges for taller towers and stays on the slider's steps", () => {
    for (const t of turbines) {
      expect(buildCost(t, 160)).toBeGreaterThan(buildCost(t, 80));
      for (let hub = 40; hub <= 160; hub += 7) {
        expect((buildCost(t, hub) - COST.min) % COST.step).toBe(0);
        expect(buildCost(t, hub)).toBeGreaterThan(COST.min);
        expect(buildCost(t, hub)).toBeLessThan(COST.max);
      }
    }
  });

  it("describes both sources", () => {
    expect(costInsight()).toContain("costs 31% more");
    expect(costInsight()).toContain("costs 13% less");
  });
});
