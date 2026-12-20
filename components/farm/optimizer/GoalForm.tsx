"use client";

import { useEffect, useState } from "react";
import { TURBULENCE_HINT, usesTurbulence, WakeModelSelect } from "@/components/farm/WakeModelSelect";
import { SlowNotice } from "@/components/SlowNotice";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { ApiClientError, listTurbinePresets } from "@/lib/apiClient";
import { listCustomTurbines } from "@/lib/localTurbines";
import { DEFAULT_GOAL } from "@/lib/optimizer";
import { siteTypeOf, startsOf } from "@/lib/siteType";
import { cancelSearch, startSearch, useSearch } from "@/lib/search";
import { useWindCatcherStore } from "@/lib/store";
import { LimitSlider, NumberField } from "./fields";

/** What the farm should achieve, and the button that looks for it. */
export function GoalForm() {
  const { goal, setGoal, ti, setTi, farm, setFarm, siteMode } = useWindCatcherStore();
  const [loadError, setLoadError] = useState<string | null>(null);
  const { entries, progress, error } = useSearch();
  const drawn = siteMode === "polygon";
  const atSea = goal.depthM != null;
  const floats = siteTypeOf(goal.depthM) === "floating";

  useEffect(() => {
    let gone = false;
    Promise.all([listTurbinePresets(), listCustomTurbines()])
      .then(([presets, custom]) => {
        if (gone) return;
        useSearch.setState({ entries: [
          ...presets.filter((p) => p.recommend).map((p) => ({ id: p.name, label: p.label, selection: { kind: "preset" as const, name: p.name }, windClass: p.windClass })),
          ...custom.map((c) => ({ id: `custom:${c.name}`, label: `${c.name} (yours)`, selection: c.spec, windClass: null })),
        ] });
      })
      .catch((e) => !gone && setLoadError(e instanceof ApiClientError ? e.message : "Could not load the turbines. Reload the page."));
    return () => {
      gone = true;
    };
  }, []);

  const included = entries?.filter((e) => !goal.excluded.includes(e.id)) ?? [];
  const toggle = (id: string) =>
    setGoal({ excluded: goal.excluded.includes(id) ? goal.excluded.filter((x) => x !== id) : [...goal.excluded, id] });

  return (
    <AnnotatedCard accent="wind" className="space-y-5">
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        <NumberField
          key={siteMode}
          label={drawn ? "Farm size (MW), optional" : "Farm size (MW)"}
          hint={drawn ? "Leave blank for the most your site can hold." : "Rounded to whole turbines."}
          blank={drawn ? "The most that fits" : undefined}
          value={goal.targetMw}
          min={0.1}
          max={1000}
          step={5}
          onChange={(targetMw) => setGoal({ targetMw })}
          onBlank={drawn ? () => setGoal({ targetMw: null }) : undefined}
        />
        <LimitSlider value={goal.lossLimit} onChange={(lossLimit) => setGoal({ lossLimit })} />
      </div>

      <details>
        <summary className="cursor-pointer text-sm text-blueprint-600">Adjust assumptions</summary>
        <div className="mt-4 space-y-5">
          <fieldset>
            <legend className="text-xs text-ink-900">{`Turbines to compare (${included.length} of ${entries?.length ?? 0})`}</legend>
            <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {entries?.map((e) => (
                <label key={e.id} className="flex items-start gap-2 text-xs text-ink-700">
                  <input type="checkbox" checked={!goal.excluded.includes(e.id)} onChange={() => toggle(e.id)} className="mt-0.5 accent-wind-500" />
                  <span className="min-w-0 break-words">{e.label}</span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-ink-500">
              The IEA 3.35 MW turbine is left out because its simplified curve gives too little energy in weak wind. Save your own turbine under Design by hand to add it here.
            </p>
          </fieldset>
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            <NumberField label="Setback from the site edge (× tip height)" hint="Tip height is hub plus blade. Our assumption; local rules differ." value={goal.setbackTips} min={0} max={10} step={0.1} onChange={(setbackTips) => setGoal({ setbackTips })} />
            {siteMode === "point" && (
              <NumberField label="Longest side (× shortest side)" hint="Keeps the farm from becoming a strip kilometres long." value={goal.maxRatio} min={1} max={100} step={0.5} onChange={(maxRatio) => setGoal({ maxRatio })} />
            )}
            <WakeModelSelect value={farm.wakeModel} onChange={(wakeModel) => setFarm({ wakeModel })} />
            <NumberField label="Turbulence intensity" disabled={!usesTurbulence(farm.wakeModel)} hint={`Assumed. ${TURBULENCE_HINT}`} value={ti} min={0.03} max={0.3} step={0.01} onChange={setTi} />
            <NumberField label={atSea ? "Build cost with fixed foundations ($/kW)" : "Build cost of a 2.5 MW turbine ($/kW)"} hint={atSea ? `World average at sea. The page adjusts it for ${floats ? "floating platforms" : "water depth"}.` : "Other sizes, rotors and towers follow from it."} value={goal.capex} min={200} max={10000} step={50} onChange={(capex) => setGoal({ capex })} />
            <NumberField label="Running cost ($/kW a year)" hint={floats ? "For fixed foundations. The page takes off 20% for floating ones, as in NREL's study." : undefined} value={goal.om} min={0} max={500} onChange={(om) => setGoal({ om })} />
            <NumberField label="Discount rate above inflation (%)" value={goal.rate} min={0} max={30} step={0.5} onChange={(rate) => setGoal({ rate })} />
            <NumberField label="Lifetime (years)" value={goal.life} min={5} max={50} onChange={(life) => setGoal({ life })} />
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => { const { targetMw, lossLimit, ...rest } = DEFAULT_GOAL; void targetMw; void lossLimit; const { capex, om, ti: calm } = startsOf(goal.depthM); setGoal({ ...rest, capex, om }); setTi(calm); }}>
            Reset assumptions
          </Button>
        </div>
      </details>

      {progress ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3 text-sm text-ink-700" role="status">
            <span className="min-w-0">{`Turbine ${progress.done + 1} of ${progress.total}: ${progress.label}`}</span>
            <Button type="button" size="sm" variant="outline" onClick={cancelSearch}>
              Cancel
            </Button>
          </div>
          <div className="h-2 bg-paper-100">
            <div className="h-full bg-wind-500 transition-[width]" style={{ width: `${(100 * (progress.done + 0.5)) / progress.total}%` }} />
          </div>
          {progress.done === 0 && <SlowNotice />}
        </div>
      ) : (
        <Button type="button" className="w-full font-mono text-sm tracking-wide uppercase" disabled={!entries} onClick={startSearch}>
          {drawn && goal.targetMw === null ? "Fill the site" : "Find the best design"}
        </Button>
      )}
      {(error ?? loadError) && (
        <p role="alert" className="text-sm text-negative">
          {error ?? loadError}
        </p>
      )}
    </AnnotatedCard>
  );
}
