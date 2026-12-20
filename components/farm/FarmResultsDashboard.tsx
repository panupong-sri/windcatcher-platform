"use client";

import { useState } from "react";
import { AepByWsChart } from "@/components/charts/AepByWsChart";
import { ChartCard } from "@/components/charts/chartKit";
import { EnergyRose } from "@/components/charts/EnergyRose";
import { GridHeatmap } from "@/components/charts/GridHeatmap";
import { WakeLossByMonth } from "@/components/charts/WakeLossByMonth";
import { YearTimeline } from "@/components/charts/YearTimeline";
import { PowerThroughYear } from "@/components/results/PowerThroughYear";
import { ResultPart } from "@/components/results/ResultPart";
import { InShort, MethodNote, MoreDetail } from "@/components/results/ResultShell";
import { WindThroughYear } from "@/components/results/WindThroughYear";
import { siteSummary, wakeSummary } from "@/lib/siteInsight";
import type { SimulateResponse, SiteDetails, TurbineSpec } from "@/lib/types";
import { usePicked } from "@/lib/yearPick";
import { FarmLayoutMap } from "./FarmLayoutMap";
import { WakeMap, type FarmCase } from "./WakeMap";
import { usesTurbulence } from "./WakeModelSelect";

const PAIR = "grid grid-cols-1 gap-6 lg:grid-cols-2";

export function FarmResultsDashboard({ result, details: d, selectedTurbineId, onSelectTurbine, spec, farm }: { result: SimulateResponse; details: SiteDetails; selectedTurbineId: number; onSelectTurbine: (id: number) => void; spec: TurbineSpec; farm: FarmCase }) {
  const count = result.perTurbine.length;
  const isFarm = count > 1;
  // The whole farm, until a turbine is picked on a map or in the list.
  const [whole, setWhole] = useState(true);
  const picked = usePicked(d);
  const turbine = isFarm && !whole ? selectedTurbineId : null;
  const pickTurbine = (id: number | null) => {
    setWhole(id === null);
    if (id !== null) onSelectTurbine(id);
  };
  const power = turbine === null ? d.farm : d.turbines[turbine];
  const name = turbine === null ? "whole farm" : `turbine ${turbine}`;

  // Start with the wind this site has most often.
  const common = result.resource.sectors.reduce((a, b) => (b.freqPct > a.freqPct ? b : a));
  const [wd, setWd] = useState(Math.round(common.dirDeg / 5) * 5);
  const [ws, setWs] = useState(Math.min(25, Math.max(3, Math.round(common.meanWs * 2) / 2)));

  const farmKw = spec.ratedKw * count;
  const tiles = [
    { label: "Energy a year", value: result.farmAepGwh.toLocaleString("en", { maximumFractionDigits: result.farmAepGwh < 1 ? 4 : result.farmAepGwh < 100 ? 2 : 1 }), unit: "GWh" },
    { label: "Capacity factor", value: ((100 * result.farmAepGwh * 1e6) / (farmKw * 8760)).toFixed(1), unit: "%", note: "of rated power, all year" },
    { label: "Wake loss", value: result.wakeLossPct.toFixed(1), unit: "%", note: "of the energy without wakes" },
    { label: "Farm size", value: (farmKw / 1000).toLocaleString("en", { maximumFractionDigits: 1 }), unit: "MW", note: `${count} ${isFarm ? "turbines" : "turbine"}` },
    {
      label: "Land use",
      value: result.landKm2.toLocaleString("en", result.landKm2 < 0.1 ? { maximumSignificantDigits: 2 } : { minimumFractionDigits: result.landKm2 < 10 ? 2 : 1, maximumFractionDigits: result.landKm2 < 10 ? 2 : 1 }),
      unit: "km²",
      note: `including ${Math.round(result.setbackM)} m around the farm`,
    },
  ];

  return (
    <div className="space-y-8">
      <InShort tiles={tiles} title="This farm in short" sentences={[...wakeSummary(result, d.farm.lossPct), ...siteSummary(d, farmKw)]} />
      <WindThroughYear details={d} cutInMs={spec.cutInMs} ti={usesTurbulence(result.wakeModel) ? result.turbineIntensity : undefined} />
      <PowerThroughYear details={d} ratedKw={spec.ratedKw} turbine={turbine} onTurbine={pickTurbine} />
      <ResultPart
        title={isFarm ? "Where wakes cost energy" : "What shapes the energy"}
        hint={isFarm ? "Which turbines stand in others' wakes, in which months, and in which winds." : "Which winds bring the energy, and the wake behind the turbine."}
      >
        {isFarm && (
          <div className={PAIR}>
            <FarmLayoutMap perTurbine={result.perTurbine} selectedId={turbine} onSelect={pickTurbine} diameterM={spec.rotorDiameterM} />
            <WakeLossByMonth lossPct={power.lossPct} name={name} month={picked.month} onMonth={picked.setMonth} />
          </div>
        )}
        <div className={PAIR}>
          <EnergyRose bars={result.aepByWd} wd={wd} onPick={setWd} />
          <WakeMap farm={farm} ws={ws} wd={wd} onWs={setWs} onWd={setWd} selectedId={turbine} onSelect={pickTurbine} />
        </div>
      </ResultPart>
      <MoreDetail hint="Every day of the year, power in every wind, and how it is calculated.">
        <YearTimeline wind={d.wind} power={power} years={d.years} picked={picked} name={isFarm ? name : undefined} />
        <div className={PAIR}>
          <ChartCard title={`Power in every wind: turbine ${selectedTurbineId}`} hint="By wind speed and direction. Lighter streaks at one direction mean another turbine stands in the way.">
            <GridHeatmap
              data={result.powerHeatmap.perTurbineKw[selectedTurbineId] ?? []}
              xValues={result.powerHeatmap.wsMs}
              yValues={result.powerHeatmap.wdDeg}
              xLabel="Wind speed [m/s]"
              yLabel="Wind direction [deg]"
              valueLabel="Power"
              valueUnit="kW"
              smooth={false}
            />
          </ChartCard>
          <AepByWsChart data={result.aepByWs} />
        </div>
        <MethodNote airDensity={result.resource.airDensity} energyScale={d.energyScale} />
      </MoreDetail>
    </div>
  );
}
