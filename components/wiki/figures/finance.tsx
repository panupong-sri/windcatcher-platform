import { WikiRefTable } from "@/components/wiki/WikiPrimitives";
import { DEFAULT_COSTS } from "@/lib/atlas/lcoe";
import { planCables } from "@/lib/cables";
import { calculate, defaultTerms, yearlyMwh } from "@/lib/finance/cashflow";
import { capexSheet, farmDesign, opexSheet } from "@/lib/finance/costs";
import { money, percent, perKwh } from "@/lib/finance/money";
import { STARTS } from "@/lib/siteType";

/** The optimizer's layout for 30 MW of low-wind turbines at Huai Bong (15.17, 101.50),
 * simulated with Jensen on 2026-12-20. Wind and wakes need the API, so they are kept here. */
export const EXAMPLE = {
  spec: { ratedKw: 3350, rotorDiameterM: 130, hubHeightM: 110, cutInMs: 3, ratedMs: 13, cutOutMs: 25 },
  layout: [[-924.6, -25.3], [-549.7, -200.1], [-174.8, -374.9], [200.1, -549.7], [575, -724.5], [-575, 724.5], [-200.1, 549.7], [174.8, 374.9], [549.7, 200.1]].map(([x, y]) => ({ x, y })),
  result: { farmAepGwh: 53.846, wakeLossPct: 6.26, landKm2: 2.2088 },
};

export function FinanceExample() {
  const { spec, layout, result } = EXAMPLE;
  const cables = planCables(layout, spec.rotorDiameterM, spec.ratedKw, { substation: null, onShore: false, grid: null, maxMw: STARTS.land.maxMw }, { atSea: false, shore: null })!;
  const farm = farmDesign("Low-wind 3.35 MW", spec, layout, result, cables);
  const terms = defaultTerms(DEFAULT_COSTS);
  const capex = capexSheet(farm, DEFAULT_COSTS).total;
  const opex = opexSheet(farm, DEFAULT_COSTS).total;
  const r = calculate({ ...terms, aepGwh: farm.aepGwh, capex, opex });
  const dollars = (v: number) => money(v, "USD", terms.fx);
  const sold = yearlyMwh({ ...terms, aepGwh: farm.aepGwh }, 50) / 1000;
  return (
    <WikiRefTable
      head={["Step", "Value", "From"]}
      rows={[
        ["Farm", `${farm.count} × ${farm.label}, ${farm.mw.toFixed(1)} MW`, `Near Huai Bong, laid out by the optimizer, with ${farm.wakeLossPct.toFixed(1)}% wake loss`],
        ["Energy after wakes", `${farm.aepGwh.toFixed(1)} GWh a year`, "The simulation"],
        ["Energy sold in year 1", `${sold.toFixed(1)} GWh`, `${terms.losses}% other losses taken off`],
        ["Build cost", `${dollars(capex)} ($${Math.round(capex / farm.mw / 1000).toLocaleString("en")} per kW)`, `The CAPEX sheet, with ${cables.km.toFixed(1)} km of cable and no grid line`],
        ["Running cost in year 1", dollars(opex), "The OPEX sheet"],
        ["Income in year 1", dollars(r.years[0].revenue), `฿${terms.price} less ฿${terms.fund} per kWh, at ฿${terms.fx} to the dollar`],
        ["Project IRR after tax", percent(r.irr), "No loan"],
        ["Owners' IRR", percent(r.ownerIrr), `${terms.loan}% borrowed at ${terms.loanRate}% for ${terms.loanYears} years`],
        ["LCOE", `${perKwh(r.lcoe, "THB", terms.fx)} per kWh`, `A return of ${terms.discount}% a year, inflation included`],
      ]}
    />
  );
}
