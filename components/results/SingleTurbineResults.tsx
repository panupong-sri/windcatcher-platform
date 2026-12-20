"use client";

import { AepByWsChart } from "@/components/charts/AepByWsChart";
import { DurationCurve } from "@/components/charts/DurationCurve";
import { EnergyRose } from "@/components/charts/EnergyRose";
import { TurbineComparison } from "@/components/charts/TurbineComparison";
import { YearTimeline } from "@/components/charts/YearTimeline";
import { siteSummary } from "@/lib/siteInsight";
import type { SimulateResponse, SiteDetails, TurbineSpec } from "@/lib/types";
import { usePicked } from "@/lib/yearPick";
import { PowerThroughYear } from "./PowerThroughYear";
import { ResultPart } from "./ResultPart";
import { InShort, MethodNote, MoreDetail } from "./ResultShell";
import { WindThroughYear } from "./WindThroughYear";

export function SingleTurbineResults({ result, details: d, spec }: { result: SimulateResponse; details: SiteDetails; spec: TurbineSpec }) {
  const picked = usePicked(d);
  const fullLoadHours = spec.ratedKw > 0 ? (result.farmAepGwh * 1e6) / spec.ratedKw : 0;
  const tiles = [
    { label: "Energy a year", value: result.farmAepGwh.toLocaleString("en", { maximumFractionDigits: result.farmAepGwh < 1 ? 4 : 2 }), unit: "GWh" },
    { label: "Capacity factor", value: (fullLoadHours / 87.6).toFixed(1), unit: "%", note: "of rated power, all year" },
    { label: "Full-load hours", value: fullLoadHours.toFixed(0), unit: "h a year" },
    { label: "Rated power", value: spec.ratedKw.toLocaleString("en"), unit: "kW" },
  ];
  return (
    <div className="space-y-8">
      <InShort tiles={tiles} title="This site in short" sentences={siteSummary(d, spec.ratedKw)} />
      <WindThroughYear details={d} cutInMs={spec.cutInMs} ti={result.turbineIntensity} />
      <PowerThroughYear details={d} ratedKw={spec.ratedKw} turbine={null} onTurbine={() => {}} />
      <ResultPart title="What shapes the energy" hint="Which winds bring it, how often the turbine runs, and how other turbines would do here.">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <EnergyRose bars={result.aepByWd} />
          {d.duration && <DurationCurve duration={d.duration} ratedKw={spec.ratedKw} />}
        </div>
        {d.comparison && <TurbineComparison turbines={d.comparison} />}
      </ResultPart>
      <MoreDetail hint="Every day of the year, energy by wind speed, and how it is calculated.">
        <YearTimeline wind={d.wind} power={d.farm} years={d.years} picked={picked} />
        <AepByWsChart data={result.aepByWs} />
        <MethodNote airDensity={result.resource.airDensity} energyScale={d.energyScale} />
      </MoreDetail>
    </div>
  );
}
