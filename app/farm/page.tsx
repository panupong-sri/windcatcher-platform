"use client";

import { useState } from "react";
import { SiteSelector } from "@/components/location/SiteSelector";
import { SlowNotice } from "@/components/SlowNotice";
import { TurbinePicker } from "@/components/turbine/TurbinePicker";
import { LayoutDesigner, MAX_TURBINES } from "@/components/farm/LayoutDesigner";
import { WakeModelSelect } from "@/components/farm/WakeModelSelect";
import { FarmResultsDashboard } from "@/components/farm/FarmResultsDashboard";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useWindCatcherStore } from "@/lib/store";
import { simulate, ApiClientError } from "@/lib/apiClient";

export default function WindFarmDesignPage() {
  const { location, years, ti, turbineSelection, turbineDetail, farm, farmResult, selectedFarmTurbineId, setTi, setTurbine, setFarm, setFarmResult, setSelectedFarmTurbineId } =
    useWindCatcherStore();

  const [showTurbinePicker, setShowTurbinePicker] = useState(!turbineDetail);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  const diameterM = turbineDetail?.spec.rotorDiameterM ?? 100;

  async function handleSimulate() {
    if (!location || !turbineSelection || farm.layout.length === 0) return;
    setSimLoading(true);
    setSimError(null);
    try {
      const result = await simulate({
        lat: location.lat,
        lon: location.lon,
        years,
        ti,
        turbine: turbineSelection,
        layout: farm.layout,
        wakeModel: farm.wakeModel,
      });
      setFarmResult(result);
    } catch (e) {
      setSimError(e instanceof ApiClientError ? e.message : "Farm simulation failed. Try again.");
    } finally {
      setSimLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <SiteSelector mapClassName="h-64" />

      <AnnotatedCard accent="wind" className="space-y-3">
        <div className="flex items-center justify-between">
          <AnnotationLabel>Turbine model</AnnotationLabel>
          <button type="button" onClick={() => setShowTurbinePicker((v) => !v)} className="font-mono text-[11px] text-wind-700 uppercase hover:underline">
            {turbineDetail ? "Change turbine" : "Pick a turbine"}
          </button>
        </div>
        {turbineDetail && !showTurbinePicker ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
            <span className="font-medium text-ink-900">{turbineDetail.label}</span>
            <span className="font-mono text-xs text-ink-500">
              {turbineDetail.spec.ratedKw.toLocaleString()} kW · Ø{turbineDetail.spec.rotorDiameterM} m · hub {turbineDetail.spec.hubHeightM} m
            </span>
          </div>
        ) : (
          <TurbinePicker
            selectedName={turbineSelection?.kind === "preset" ? turbineSelection.name : turbineDetail ? "custom" : null}
            onSelect={(selection, label, spec, curve) => {
              setTurbine(selection, { label, spec, curve });
              setShowTurbinePicker(false);
            }}
          />
        )}
      </AnnotatedCard>

      {location && turbineDetail && (
        <>
          <LayoutDesigner
            layout={farm.layout}
            onLayoutChange={(layout) => setFarm({ layout })}
            gridParams={farm.gridParams}
            onGridParamsChange={(gridParams) => setFarm({ gridParams })}
            diameterM={diameterM}
          />

          <AnnotatedCard accent="wind" className="space-y-3">
            <AnnotationLabel>Simulation setup</AnnotationLabel>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <WakeModelSelect value={farm.wakeModel} onChange={(wakeModel) => setFarm({ wakeModel })} />
              <div>
                <Label className="mb-1 text-xs font-normal">Turbulence intensity (assumed)</Label>
                <Input type="number" step="0.01" min={0.03} max={0.3} value={ti} onChange={(e) => setTi(Number(e.target.value))} />
              </div>
              <div className="flex items-end">
                <Button
                  type="button"
                  className="w-full"
                  disabled={simLoading || farm.layout.length === 0 || farm.layout.length > MAX_TURBINES}
                  onClick={handleSimulate}
                >
                  {simLoading ? "Simulating farm…" : "Simulate farm"}
                </Button>
              </div>
            </div>
            {simLoading && <SlowNotice />}
            {simError && <p className="text-xs text-negative">{simError}</p>}
          </AnnotatedCard>

          {farmResult ? (
            <FarmResultsDashboard
              result={farmResult}
              selectedTurbineId={selectedFarmTurbineId}
              onSelectTurbine={setSelectedFarmTurbineId}
              diameterM={diameterM}
              location={location}
              years={years}
              ti={ti}
              turbine={turbineSelection!}
              layout={farm.layout}
              wakeModel={farm.wakeModel}
            />
          ) : (
            <AnnotatedCard dashed className="flex h-40 flex-col items-center justify-center text-center">
              <p className="max-w-sm text-sm text-ink-600">
                Lay out your farm and hit Simulate to see total &amp; per-turbine AEP, an interactive power heatmap, time series, and the wake map.
              </p>
            </AnnotatedCard>
          )}
        </>
      )}
    </div>
  );
}
