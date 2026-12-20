import { expect, it } from "vitest";
import { planCables, type CableChoice } from "@/lib/cables";
import { DEFAULT_GOAL } from "@/lib/optimizer";
import { STARTS } from "@/lib/siteType";
import { calculate, defaultTerms, type Terms } from "./cashflow";
import { capexSheet, farmDesign, opexSheet } from "./costs";
import { payload } from "./exportExcel";
import type { Currency } from "./money";

const spec = { ratedKw: 3000, rotorDiameterM: 120, hubHeightM: 100, cutInMs: 3, ratedMs: 12, cutOutMs: 25 };
const layout = Array.from({ length: 10 }, (_, i) => ({ x: (i % 5) * 900, y: Math.floor(i / 5) * 1100 }));

/** `sea` is the water depth. */
function example(currency: Currency, changes: Partial<Terms> = {}, sea: number | null = null, choice: Partial<CableChoice> = {}, big = 1) {
  const machine = { ...spec, ratedKw: spec.ratedKw * big };
  const goal = { ...DEFAULT_GOAL, ...(sea !== null && { capex: STARTS.sea.capex, om: STARTS.sea.om }), depthM: sea };
  const cables = planCables(layout, spec.rotorDiameterM, machine.ratedKw, { substation: null, onShore: false, grid: { km: 12 }, maxMw: 30, ...choice }, { atSea: sea !== null, shore: { x: 0, y: -15000 } })!;
  const farm = farmDesign("=Test 3 MW", machine, layout, { farmAepGwh: 92 * big, wakeLossPct: 6.1, landKm2: 6.4 }, cables, sea);
  const terms = { ...defaultTerms(goal), ...changes };
  const [capex, opex] = [capexSheet(farm, goal), opexSheet(farm, goal)];
  const returns = calculate({ ...terms, aepGwh: farm.aepGwh, capex: capex.total, opex: opex.total });
  return payload({ location: { lat: 14.9, lon: 101.5 }, farm, terms, capex, opex, returns, currency });
}

/** backend/tests/test_export.py recalculates the workbook's formulas for these
 * cases and compares them with the numbers here. After changing the model run
 * `npx vitest run -u`. */
it("matches the cases the Excel test uses", async () => {
  const cases = {
    usual: example("USD"),
    baht: example("THB", { level: 90 }),
    // Losses to carry forward, no holiday, loan as long as the farm lives, rising price.
    losses: example("USD", { level: 75, writeOff: 5, holiday: 0, loanYears: 20, life: 20, priceRise: 1.5 }),
    poor: example("USD", { price: 1.2 }),
    // 360 MW needs two export cables.
    sea: example("USD", { price: 6 }, 25, { grid: null }, 12),
    floating: example("THB", { price: 8 }, 120),
    nearShore: example("USD", { price: 5 }, 12, { onShore: true, grid: { km: 3 } }),
    noLoan: example("THB", { loan: 0, loanRate: 0 }),
  };
  await expect(JSON.stringify(cases, null, 1)).toMatchFileSnapshot("../../backend/tests/financial_cases.json");
});
