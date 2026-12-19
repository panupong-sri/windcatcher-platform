"use client";

import { useMemo, useState } from "react";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { GridHeatmap } from "@/components/charts/GridHeatmap";
import { TimeSeriesPanel } from "@/components/charts/TimeSeriesPanel";
import { PowerVsTimeChart } from "@/components/charts/PowerVsTimeChart";
import { FarmLayoutMap } from "./FarmLayoutMap";
import { useFlowMap } from "@/lib/useFlowMap";
import type { SimulateResponse, TurbineSelection, LayoutPoint } from "@/lib/types";

export function FarmResultsDashboard({
  result,
  selectedTurbineId,
  onSelectTurbine,
  diameterM,
  location,
  years,
  ti,
  turbine,
  layout,
  wakeModel,
}: {
  result: SimulateResponse;
  selectedTurbineId: number;
  onSelectTurbine: (id: number) => void;
  diameterM: number;
  location: { lat: number; lon: number };
  years: number;
  ti: number;
  turbine: TurbineSelection;
  layout: LayoutPoint[];
  wakeModel: string;
}) {
  const isFarm = result.perTurbine.length > 1;
  const selected = result.perTurbine.find((p) => p.id === selectedTurbineId) ?? result.perTurbine[0];

  const heatmapData = result.powerHeatmap.perTurbineKw[selectedTurbineId] ?? [];
  // Power(wd,ws) is stored [wd][ws]; GridHeatmap expects [row=y][col=x] = [wd][ws], which matches directly.

  const [ws, setWs] = useState(9.0);
  const [wd, setWd] = useState(270);
  const { flowMap, loading: flowLoading, error: flowError } = useFlowMap({ location, years, ti, turbine, layout, wakeModel, ws, wd });

  const flowMarkers = useMemo(
    () => flowMap?.turbines.map((t) => ({ id: t.id, x: t.x, y: t.y, highlighted: t.id === selectedTurbineId })) ?? [],
    [flowMap, selectedTurbineId]
  );

  const tiles = [
    { label: "Total farm AEP", value: result.farmAepGwh.toLocaleString(undefined, { maximumFractionDigits: 2 }), unit: "GWh / yr" },
    { label: "Wake loss (farm)", value: result.wakeLossPct.toFixed(1), unit: "%", note: "vs. no-wake AEP" },
    { label: `Turbine ${selected.id} AEP`, value: selected.aepGwh.toFixed(3), unit: "GWh / yr" },
    { label: `Turbine ${selected.id} wake loss`, value: selected.wakeLossPct.toFixed(1), unit: "%" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="border border-paper-200 bg-card p-4">
            <div className="font-mono text-[11px] tracking-wide text-muted-foreground uppercase">{t.label}</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-ink-900">
              {t.value}
              {t.unit && <span className="ml-1 text-sm font-normal text-muted-foreground">{t.unit}</span>}
            </div>
            {t.note && <div className="mt-1 text-xs text-muted-foreground">{t.note}</div>}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FarmLayoutMap perTurbine={result.perTurbine} selectedId={selectedTurbineId} onSelect={onSelectTurbine} diameterM={diameterM} />
        <AnnotatedCard accent="wind">
          <AnnotationLabel className="mb-3 block">Turbine {selectedTurbineId} power [kW] vs. wind direction &amp; speed</AnnotationLabel>
          <GridHeatmap
            data={heatmapData}
            xValues={result.powerHeatmap.wsMs}
            yValues={result.powerHeatmap.wdDeg}
            xLabel="Wind speed [m/s]"
            yLabel="Wind direction [deg]"
            valueLabel="Power"
            valueUnit="kW"
            smooth={false}
          />
        </AnnotatedCard>
      </div>

      <TimeSeriesPanel timeDays={result.timeseries.timeDays} wdDeg={result.timeseries.wdAmbient} wsMs={result.timeseries.wsAmbient} ti={ti} />

      <PowerVsTimeChart
        timeDays={result.timeseries.timeDays}
        perTurbineKw={result.timeseries.perTurbineKw}
        selectedTurbineId={selectedTurbineId}
        showFarmTotalToggle={isFarm}
      />

      <AnnotatedCard accent="wind" className="space-y-3">
        <AnnotationLabel>Interactive wake map</AnnotationLabel>
        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2 text-xs text-ink-600">
            Wind speed
            <input type="range" min={3} max={25} step={0.5} value={ws} onChange={(e) => setWs(Number(e.target.value))} />
            <span className="font-mono text-ink-900">{ws.toFixed(1)} m/s</span>
          </label>
          <label className="flex items-center gap-2 text-xs text-ink-600">
            Wind direction
            <input type="range" min={0} max={355} step={5} value={wd} onChange={(e) => setWd(Number(e.target.value))} />
            <span className="font-mono text-ink-900">{wd}°</span>
          </label>
          {flowLoading && <span className="font-mono text-[10px] text-muted-foreground uppercase">Computing…</span>}
        </div>
        {flowError && <p className="text-xs text-negative">{flowError}</p>}
        {flowMap && (
          <GridHeatmap
            data={flowMap.wsEff}
            xValues={flowMap.xGrid}
            yValues={flowMap.yGrid}
            xLabel="x [m]"
            yLabel="y [m]"
            valueLabel="Wind speed"
            valueUnit="m/s"
            smooth
            yInverted
            height={380}
            markers={flowMarkers}
            onMarkerClick={onSelectTurbine}
          />
        )}
      </AnnotatedCard>
    </div>
  );
}
