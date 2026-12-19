"use client";

import { useEffect, useState } from "react";
import { SiteSelector } from "@/components/location/SiteSelector";
import { SlowNotice } from "@/components/SlowNotice";
import { WindRose } from "@/components/charts/WindRose";
import { TurbinePicker } from "@/components/turbine/TurbinePicker";
import { TurbineSpecCard } from "@/components/turbine/TurbineSpecCard";
import { SingleTurbineResults } from "@/components/results/SingleTurbineResults";
import { AnnotatedCard, AnnotationLabel } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { useWindCatcherStore } from "@/lib/store";
import { getWindResource, simulate, ApiClientError } from "@/lib/apiClient";

const DEFAULT_PREVIEW_HUB_HEIGHT = 100;

export default function WindCatcherSinglePage() {
  const {
    location,
    years,
    ti,
    resource,
    turbineSelection,
    turbineDetail,
    singleResult,
    setResource,
    setTurbine,
    setSingleResult,
  } = useWindCatcherStore();

  const [resourceLoading, setResourceLoading] = useState(false);
  const [resourceError, setResourceError] = useState<string | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  // Load a generic-height wind resource as soon as a pin is dropped, so the
  // wind rose appears before a turbine (and its exact hub height) is chosen.
  useEffect(() => {
    if (!location) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      setResourceLoading(true);
      setResourceError(null);
      getWindResource({ lat: location.lat, lon: location.lon, hubHeightM: turbineDetail?.spec.hubHeightM ?? DEFAULT_PREVIEW_HUB_HEIGHT, years })
        .then((r) => !cancelled && setResource(r))
        .catch((e) => !cancelled && setResourceError(e instanceof ApiClientError ? e.message : "Could not load wind data."))
        .finally(() => !cancelled && setResourceLoading(false));
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.lat, location?.lon, turbineDetail?.spec.hubHeightM]);

  async function handleSimulate() {
    if (!location || !turbineSelection) return;
    setSimLoading(true);
    setSimError(null);
    try {
      const result = await simulate({
        lat: location.lat,
        lon: location.lon,
        years,
        ti,
        turbine: turbineSelection,
        layout: [{ x: 0, y: 0 }],
        wakeModel: "NOJ",
      });
      setSingleResult(result);
      setResource(result.resource);
    } catch (e) {
      setSimError(e instanceof ApiClientError ? e.message : "Simulation failed. Try again.");
    } finally {
      setSimLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <SiteSelector />
        <p className="mt-1.5 text-xs text-ink-600">
          <a href="https://open-meteo.com/" target="_blank" rel="noopener" className="text-blueprint-600 hover:underline">
            Weather data by Open-Meteo.com
          </a>
          {": hourly ERA5 reanalysis"}
          {resource && ` for ${resource.dataYears[0]}–${resource.dataYears[1]}`}
          {". Good for comparing sites and early estimates, not a bankable resource assessment."}
        </p>
      </div>

      {location && (
        <div>
          {resourceLoading && !resource && (
            <AnnotatedCard dashed className="flex min-h-40 flex-col items-center justify-center gap-3">
              <span className="font-mono text-xs text-muted-foreground uppercase">Loading wind data…</span>
              <SlowNotice />
            </AnnotatedCard>
          )}
          {resourceError && (
            <AnnotatedCard accent="wind" className="border-negative text-negative">
              {resourceError}
            </AnnotatedCard>
          )}
          {resource && (
            <div className="space-y-1">
              <WindRose sectors={resource.sectors} />
              <p className="text-xs text-ink-500">
                Mean wind speed {resource.meanWindSpeed} m/s at {resource.hubHeightM} m · Weibull A {resource.weibullA}, k{" "}
                {resource.weibullK} · shear exponent α {resource.shearExponent} · data years {resource.dataYears[0]}–
                {resource.dataYears[1]}
              </p>
            </div>
          )}
        </div>
      )}

      {location && resource && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1fr]">
          <TurbinePicker
            selectedName={turbineSelection?.kind === "preset" ? turbineSelection.name : (turbineDetail ? "custom" : null)}
            onSelect={(selection, label, spec, curve) => setTurbine(selection, { label, spec, curve })}
          />
          {turbineDetail ? (
            <TurbineSpecCard label={turbineDetail.label} spec={turbineDetail.spec} curve={turbineDetail.curve} />
          ) : (
            <AnnotatedCard dashed className="flex h-64 flex-col items-center justify-center text-center">
              <AnnotationLabel className="mb-2 block">No turbine selected</AnnotationLabel>
              <p className="max-w-xs text-sm text-ink-600">Pick a turbine from the PyWake catalog, or customize your own.</p>
            </AnnotatedCard>
          )}
        </div>
      )}

      {location && resource && turbineDetail && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <AnnotationLabel>Single-turbine simulation</AnnotationLabel>
            <Button type="button" onClick={handleSimulate} disabled={simLoading}>
              {simLoading ? "Simulating…" : "Simulate"}
            </Button>
          </div>
          {simError && (
            <AnnotatedCard accent="wind" className="border-negative text-negative">
              {simError}
            </AnnotatedCard>
          )}
          {singleResult ? (
            <SingleTurbineResults result={singleResult} spec={turbineDetail.spec} />
          ) : (
            <AnnotatedCard dashed className="flex h-40 flex-col items-center justify-center text-center">
              <p className="max-w-xs text-sm text-ink-600">Run the simulation to see AEP, AEP vs. wind speed, and AEP vs. wind direction.</p>
            </AnnotatedCard>
          )}
        </div>
      )}
    </div>
  );
}
