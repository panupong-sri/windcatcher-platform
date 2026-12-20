"use client";

import { useEffect, useState } from "react";
import { SiteSelector } from "@/components/location/SiteSelector";
import { SlowNotice } from "@/components/SlowNotice";
import { WindRose } from "@/components/charts/WindRose";
import { TurbinePicker } from "@/components/turbine/TurbinePicker";
import { TurbineSpecCard } from "@/components/turbine/TurbineSpecCard";
import { SingleTurbineResults } from "@/components/results/SingleTurbineResults";
import { AnnotatedCard } from "@/components/ui/blueprint";
import { Button } from "@/components/ui/button";
import { StepPlaceholder, StepSection } from "@/components/ui/step-section";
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
    if (!location) return setSimError("Choose a location in Step 1 first.");
    if (!turbineSelection) return setSimError("Choose a turbine in Step 3 first.");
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
        siteDetails: true,
      });
      const now = useWindCatcherStore.getState();
      if (now.location !== location || now.turbineSelection !== turbineSelection) {
        setSimError("The site or turbine changed during the calculation. Calculate again.");
        return;
      }
      setSingleResult(result);
      setResource(result.resource);
    } catch (e) {
      setSimError(e instanceof ApiClientError ? e.message : "Calculation failed. Try again.");
    } finally {
      setSimLoading(false);
    }
  }

  return (
    <div className="space-y-12">
      <StepSection n={1} title="Choose the location" hint="Click the map or enter coordinates. Wind Farm Design uses the same site.">
        <SiteSelector />
      </StepSection>

      <StepSection
        n={2}
        title="Check the wind"
        hint="How strong the wind is here, and where it comes from. The height follows the turbine you choose in Step 3."
      >
        {!location ? (
          <StepPlaceholder>Choose a location in Step 1 to see its wind.</StepPlaceholder>
        ) : (
          <div className="space-y-3">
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
                  {resource.weibullK} · shear exponent α {resource.shearExponent} · air density {resource.airDensity.toFixed(2)} kg/m³
                </p>
              </div>
            )}
          </div>
        )}
        <p className="text-xs text-ink-600">
          <a href="https://open-meteo.com/" target="_blank" rel="noopener" className="text-blueprint-600 hover:underline">
            Weather data by Open-Meteo.com
          </a>
          {": hourly weather from ECMWF's IFS weather model, 9 km grid"}
          {resource && `, for ${resource.dataYears[0]}–${resource.dataYears[1]}`}
          {". Good for comparing sites and early estimates, not a bankable resource assessment."}
        </p>
      </StepSection>

      <StepSection n={3} title="Choose the turbine" hint="Pick one from the PyWake catalog, or enter your own power curve.">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <TurbinePicker
            selectedName={turbineSelection?.kind === "preset" ? turbineSelection.name : turbineDetail ? "custom" : null}
            onSelect={(selection, label, spec, curve) => setTurbine(selection, { label, spec, curve })}
          />
          {turbineDetail ? (
            <TurbineSpecCard label={turbineDetail.label} spec={turbineDetail.spec} curve={turbineDetail.curve} />
          ) : (
            <StepPlaceholder>Choose a turbine to see its size and power curve.</StepPlaceholder>
          )}
        </div>
      </StepSection>

      <StepSection
        n={4}
        title="Calculate the energy"
        hint="Combines the wind and air density in Step 2 with the turbine's power curve. Calculate again after any change above."
      >
        <div className="space-y-3">
          <Button
            type="button"
            onClick={handleSimulate}
            disabled={simLoading}
            className="w-full font-mono text-sm tracking-wide uppercase"
          >
            {simLoading ? "Calculating…" : "Calculate energy"}
          </Button>
          {simLoading && <SlowNotice />}
          {simError && (
            <AnnotatedCard accent="wind" className="border-negative text-negative">
              {simError}
            </AnnotatedCard>
          )}
        </div>
      </StepSection>

      <StepSection
        n={5}
        title="Review the results"
        hint="Expected energy in a year, when it comes, and how other turbines would do here."
      >
        {singleResult?.siteDetails && turbineDetail ? (
          <SingleTurbineResults result={singleResult} details={singleResult.siteDetails} spec={turbineDetail.spec} />
        ) : (
          <StepPlaceholder>Calculate the energy in Step 4 to see the results.</StepPlaceholder>
        )}
      </StepSection>
    </div>
  );
}
