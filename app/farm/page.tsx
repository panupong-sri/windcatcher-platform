"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SiteSelector } from "@/components/location/SiteSelector";
import { SiteType } from "@/components/location/SiteType";
import { SlowNotice } from "@/components/SlowNotice";
import { TurbinePicker } from "@/components/turbine/TurbinePicker";
import { LayoutDesigner, MAX_TURBINES } from "@/components/farm/LayoutDesigner";
import { TURBULENCE_HINT, usesTurbulence, WakeModelSelect } from "@/components/farm/WakeModelSelect";
import { FarmView3D } from "@/components/farm/FarmView3D";
import { CompareTurbines, useDesigns } from "@/components/farm/optimizer/CompareTurbines";
import { CompareLayouts } from "@/components/farm/optimizer/CompareLayouts";
import { ImprovePanel } from "@/components/farm/optimizer/ImprovePanel";
import { GoalForm } from "@/components/farm/optimizer/GoalForm";
import { FarmResultsDashboard } from "@/components/farm/FarmResultsDashboard";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { StepPlaceholder, StepSection } from "@/components/ui/step-section";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useSearch } from "@/lib/search";
import { toMetres } from "@/lib/sitePolygon";
import { useWindCatcherStore, type DesignMode } from "@/lib/store";
import { cn } from "@/lib/utils";
import { simulate, ApiClientError } from "@/lib/apiClient";

const DESIGN_MODES: { key: DesignMode; label: string; text: string }[] = [
  { key: "find", label: "Find the best design", text: "Give the farm's size in MW. The page compares turbines and layouts." },
  { key: "hand", label: "Design by hand", text: "Choose the turbine and place the grid yourself." },
];

export default function WindFarmDesignPage() {
  const { location, years, ti, turbineSelection, turbineDetail, farm, farmResult, selectedFarmTurbineId, setTi, setTurbine, setFarm, setFarmResult, setSelectedFarmTurbineId, designMode, setDesignMode, applied, siteMode, corners, goal } =
    useWindCatcherStore();

  const improving = useSearch((s) => s.improving);
  const atSea = goal.depthM != null;
  const [changingTurbine, setChangingTurbine] = useState(false);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const drawn = siteMode === "polygon" && corners.length >= 3 && location;
  const boundary = useMemo(() => (drawn ? toMetres(corners, drawn) : undefined), [corners, drawn]);

  async function handleSimulate() {
    if (!location) return setSimError("Choose a location in Step 1 first.");
    if (!turbineSelection) return setSimError(finding ? "Use a design from Step 3 or 4 first." : "Choose a turbine in Step 2 first.");
    if (farm.layout.length === 0) return setSimError(`Add at least one turbine to the layout in Step ${first} first.`);
    if (farm.layout.length > MAX_TURBINES) return setSimError(`The layout can have up to ${MAX_TURBINES} turbines. Remove some in Step ${first}.`);
    setSimLoading(true);
    setSimError(null);
    try {
      const result = await simulate({
        lat: location.lat,
        lon: location.lon,
        years,
        ti,
        atSea,
        turbine: turbineSelection,
        layout: farm.layout,
        wakeModel: farm.wakeModel,
        siteDetails: true,
        setbackTips: goal.setbackTips,
        boundary,
      });
      const now = useWindCatcherStore.getState();
      if (
        now.location !== location ||
        now.turbineSelection !== turbineSelection ||
        now.ti !== ti ||
        (now.goal.depthM != null) !== atSea ||
        now.siteMode !== siteMode ||
        now.goal.setbackTips !== goal.setbackTips ||
        now.farm.layout !== farm.layout ||
        now.farm.wakeModel !== farm.wakeModel
      ) {
        setSimError("The design changed during the simulation. Simulate again.");
        return;
      }
      setFarmResult(result);
    } catch (e) {
      setSimError(e instanceof ApiClientError ? e.message : "Farm simulation failed. Try again.");
    } finally {
      setSimLoading(false);
    }
  }

  const finding = designMode === "find";
  const designs = useDesigns();
  /** Number of the layout step; the optimizer adds two before it. */
  const first = finding ? 5 : 3;
  // Drawn on the map: the layout in use, else the one being looked at.
  const onMap = !finding || applied ? farm.layout : designs?.viewed?.option?.layout;
  const ready = location && turbineSelection && turbineDetail && farmResult?.siteDetails;

  return (
    <div className="space-y-12">
      <StepSection n={1} title="Choose the site" hint="Use a single point if there is open space around it, or a polygon to keep the farm inside your area. Then say if it is on land or at sea.">
        <SiteSelector land mapClassName="h-80" turbines={onMap} />
        <AnnotatedCard accent="wind">
          <SiteType />
        </AnnotatedCard>
      </StepSection>

      <StepSection n={2} title={finding ? "Set the goal" : "Choose the turbine"} hint={finding ? "The page looks for the cheapest power on the least land." : "Every turbine in the farm is this model. Single Turbine uses the same one."}>
        <div role="group" aria-label="How to design the farm" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {DESIGN_MODES.map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={designMode === m.key}
              onClick={() => setDesignMode(m.key)}
              className={cn("border p-3 text-left", designMode === m.key ? "border-wind-500 bg-wind-50" : "border-paper-200 hover:bg-paper-50")}
            >
              <span className="block text-sm font-medium text-ink-900">{m.label}</span>
              <span className="mt-0.5 block text-xs text-ink-600">{m.text}</span>
            </button>
          ))}
        </div>
        {finding ? (
          <GoalForm />
        ) : turbineDetail && !changingTurbine ? (
          <AnnotatedCard accent="wind" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
            <span className="font-medium text-ink-900">{turbineDetail.label}</span>
            <span className="font-mono text-xs text-ink-500">
              {turbineDetail.spec.ratedKw.toLocaleString()} kW · Ø{turbineDetail.spec.rotorDiameterM} m · hub {turbineDetail.spec.hubHeightM} m
            </span>
            <Button type="button" size="sm" variant="outline" onClick={() => setChangingTurbine(true)}>
              Change turbine
            </Button>
          </AnnotatedCard>
        ) : (
          <div className="space-y-3">
            <TurbinePicker
              selectedName={turbineSelection?.kind === "preset" ? turbineSelection.name : turbineDetail ? "custom" : null}
              onSelect={(selection, label, spec, curve) => {
                setTurbine(selection, { label, spec, curve });
                setChangingTurbine(false);
              }}
            />
            {turbineDetail && (
              <Button type="button" size="sm" variant="outline" onClick={() => setChangingTurbine(false)}>
                Keep {turbineDetail.label}
              </Button>
            )}
          </div>
        )}
      </StepSection>

      {finding && (
        <StepSection n={3} title="Compare the turbines" hint="One design is recommended. Look at any other, then use the one you want.">
          {designs ? <CompareTurbines /> : <StepPlaceholder>Find the best design in Step 2 to compare turbines.</StepPlaceholder>}
        </StepSection>
      )}

      {finding && (
        <StepSection n={4} title="Compare the layouts" hint="See what spacing, layout type and angle do for the turbine on screen. Click a point to choose another layout.">
          {designs?.viewed?.option ? <CompareLayouts /> : <StepPlaceholder>Find the best design in Step 2 to compare layouts.</StepPlaceholder>}
        </StepSection>
      )}

      <StepSection
        n={first}
        title={finding ? "Fine-tune the layout" : "Lay out the farm"}
        hint={finding ? "Optional. Let the page move turbines one by one, or drag them yourself. Place the substation to see the cables." : "Generate a grid, then drag, add or remove turbines by hand. Place the substation to see the cables."}
      >
        {turbineDetail && farm.layout.length > 0 && <ImprovePanel />}
        {turbineDetail ? (
          <LayoutDesigner
            layout={farm.layout}
            onLayoutChange={(layout) => setFarm({ layout })}
            gridParams={farm.gridParams}
            onGridParamsChange={(gridParams) => setFarm({ gridParams })}
            diameterM={turbineDetail.spec.rotorDiameterM}
            boundary={boundary}
            location={location}
            showGrid={!finding}
          />
        ) : (
          <StepPlaceholder>{finding ? "Use a design from Step 3 or 4 first." : "Choose a turbine in Step 2 first. The spacing depends on its rotor size."}</StepPlaceholder>
        )}
      </StepSection>

      <StepSection
        n={first + 1}
        title="Simulate the farm"
        hint="Choose how the wakes are calculated, then run a full year of wind. Simulate again after any change above."
      >
        <AnnotatedCard accent="wind" className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <WakeModelSelect value={farm.wakeModel} onChange={(wakeModel) => setFarm({ wakeModel })} />
            <div>
              <Label htmlFor="farm-ti" className="mb-1 text-xs font-normal">
                Turbulence intensity (assumed)
              </Label>
              <Input id="farm-ti" type="number" step="0.01" min={0.03} max={0.3} value={ti} disabled={!usesTurbulence(farm.wakeModel)} onChange={(e) => setTi(Number(e.target.value))} />
              <p className="mt-1 text-xs text-ink-500">{TURBULENCE_HINT}</p>
            </div>
          </div>
          <Button
            type="button"
            className="w-full font-mono text-sm tracking-wide uppercase"
            disabled={simLoading || improving}
            onClick={handleSimulate}
          >
            {simLoading ? "Simulating…" : "Simulate farm"}
          </Button>
          {simLoading && <SlowNotice />}
          {improving && (
            <p role="status" className="text-sm text-ink-600">
              {`The layout is still being improved in Step ${first}. Wait until it finishes, or stop it there, then simulate.`}
            </p>
          )}
          {simError && (
            <p role="alert" className="text-sm text-negative">
              {simError}
            </p>
          )}
        </AnnotatedCard>
      </StepSection>

      <StepSection
        n={first + 2}
        title="Review the results"
        hint="What the farm makes, when it makes it, and what wakes cost. Click a turbine to see its own year."
      >
        {ready ? (
          <>
            <FarmResultsDashboard
              key={`${farmResult.farmAepGwh} ${farmResult.perTurbine.length}`}
              result={farmResult}
              details={farmResult.siteDetails!}
              selectedTurbineId={selectedFarmTurbineId}
              onSelectTurbine={setSelectedFarmTurbineId}
              spec={turbineDetail.spec}
              farm={{ location, years, ti, atSea, turbine: turbineSelection, layout: farm.layout, wakeModel: farm.wakeModel }}
            />
            <Link href="/financial" className="group flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border border-wind-500 bg-wind-50 p-4 text-sm hover:bg-wind-100">
              <span className="text-ink-700">What would this farm cost, and what would it earn?</span>
              <span className="inline-flex items-center gap-1.5 font-medium text-wind-700">
                Open the Financial page
                <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </>
        ) : (
          <StepPlaceholder>{improving ? `The layout is still being improved in Step ${first}. Results appear once you simulate the finished layout.` : `Simulate the farm in Step ${first + 1} to see the results.`}</StepPlaceholder>
        )}
      </StepSection>

      <StepSection
        n={first + 3}
        title="Explore the wakes in 3D"
        hint="Starts with this site's average wind speed and most common direction. Change them in the wind console."
      >
        {ready ? (
          <FarmView3D
            location={location}
            years={years}
            ti={ti}
            atSea={atSea}
            turbine={turbineSelection}
            turbineDetail={turbineDetail}
            layout={farm.layout}
            wakeModel={farm.wakeModel}
            resource={farmResult.resource}
          />
        ) : (
          <StepPlaceholder>{`Simulate the farm in Step ${first + 1} to see its wakes in 3D.`}</StepPlaceholder>
        )}
      </StepSection>
    </div>
  );
}
