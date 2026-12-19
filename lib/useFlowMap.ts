import { useEffect, useState } from "react";
import { getFlowMap, ApiClientError } from "./apiClient";
import type { Location, TurbineSelection, LayoutPoint, FlowMapResponse } from "./types";

/** Debounced, cancellation-safe fetch of the wake flow map for a given
 * (ws, wd) — shared by the Farm Design results dashboard and the 3D view's
 * wake-deficit plane, both of which let the user drag ws/wd sliders. */
export function useFlowMap(params: {
  location: Location | null;
  years: number;
  ti: number;
  turbine: TurbineSelection | null;
  layout: LayoutPoint[];
  wakeModel: string;
  ws: number;
  wd: number;
  /** Slice height in metres — omit for hub height. */
  height?: number;
  debounceMs?: number;
}) {
  const { location, years, ti, turbine, layout, wakeModel, ws, wd, height, debounceMs = 300 } = params;
  const [flowMap, setFlowMap] = useState<FlowMapResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      if (!location || !turbine || layout.length === 0) {
        setFlowMap(null);
        return;
      }
      setLoading(true);
      setError(null);
      getFlowMap({ lat: location.lat, lon: location.lon, years, ti, turbine, layout, wakeModel, ws, wd, height })
        .then((fm) => !cancelled && setFlowMap(fm))
        .catch((e) => !cancelled && setError(e instanceof ApiClientError ? e.message : "Could not compute wake map."))
        .finally(() => !cancelled && setLoading(false));
    }, debounceMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.lat, location?.lon, years, ti, turbine, JSON.stringify(layout), wakeModel, ws, wd, height, debounceMs]);

  return { flowMap, loading, error };
}
