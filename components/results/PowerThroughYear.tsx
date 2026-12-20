"use client";

import { MonthlyEnergyChart } from "@/components/charts/MonthlyEnergyChart";
import { PowerHills } from "@/components/charts/PowerHills";
import type { SiteDetails } from "@/lib/types";
import { usePicked } from "@/lib/yearPick";
import { ResultPart } from "./ResultPart";

/** `turbine` is null for the whole farm. */
export function PowerThroughYear({ details, ratedKw, turbine, onTurbine }: { details: SiteDetails; ratedKw: number; turbine: number | null; onTurbine: (id: number | null) => void }) {
  const { month, setMonth } = usePicked(details);
  const { turbines, farm, years } = details;
  const isFarm = turbines.length > 1;
  const power = turbine === null ? farm : (turbines[turbine] ?? farm);
  return (
    <ResultPart
      title="The power through the year"
      hint={isFarm ? "When the energy comes, for the whole farm or any one turbine, after wakes." : "When the energy comes, by month and hour of the day."}
      action={
        isFarm && (
          <label className="flex items-center gap-2 text-xs text-ink-600">
            Show
            <select
              value={turbine ?? "farm"}
              onChange={(e) => onTurbine(e.target.value === "farm" ? null : Number(e.target.value))}
              className="h-9 border border-paper-200 bg-card px-2 text-sm text-ink-900 pointer-coarse:text-base"
            >
              <option value="farm">{`Whole farm (${turbines.length} turbines)`}</option>
              {turbines.map((_, id) => (
                <option key={id} value={id}>{`Turbine ${id}`}</option>
              ))}
            </select>
          </label>
        )
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PowerHills power={power} ratedKw={turbine === null && isFarm ? ratedKw * turbines.length : ratedKw} month={month} onMonth={setMonth} />
        <MonthlyEnergyChart monthlyMwh={power.monthlyMwh} years={years} month={month} onMonth={setMonth} />
      </div>
    </ResultPart>
  );
}
