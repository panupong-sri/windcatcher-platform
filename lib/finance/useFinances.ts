import { useMemo } from "react";
import { useWindCatcherStore } from "@/lib/store";
import { useCables } from "@/lib/useCables";
import { calculate, defaultTerms, type Project } from "./cashflow";
import { capexSheet, farmDesign, opexSheet } from "./costs";
import type { Finances } from "./exportExcel";

/** The farm design with its costs and returns; null until a farm is simulated. */
export function useFinances(): (Finances & { project: Project }) | null {
  const { location, turbineDetail, farm, farmResult, goal, finance } = useWindCatcherStore();
  const cables = useCables();
  return useMemo(() => {
    if (!cables || !location || !turbineDetail || !farmResult || !farm.layout.length) return null;
    const design = farmDesign(turbineDetail.label, turbineDetail.spec, farm.layout, farmResult, cables, goal.depthM ?? null);
    const { currency, unitCosts } = finance;
    const terms = { ...defaultTerms(goal, finance.terms.inflation), ...finance.terms };
    const capex = capexSheet(design, goal, unitCosts);
    const opex = opexSheet(design, goal, unitCosts);
    const project = { ...terms, aepGwh: design.aepGwh, capex: capex.total, opex: opex.total };
    return { location, farm: design, terms, capex, opex, project, returns: calculate(project), currency };
  }, [location, turbineDetail, farm.layout, farmResult, goal, finance, cables]);
}
