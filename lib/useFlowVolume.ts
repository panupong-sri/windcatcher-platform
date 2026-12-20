import { useEffect, useState } from "react";
import { getFlowVolume, ApiClientError } from "./apiClient";
import { decodeFlowVolume, type FlowVolume } from "./flowVolume";
import type { Location, TurbineSelection, LayoutPoint } from "./types";

/** Debounced, cancellation-safe fetch of the full 3D wake volume — same
 * pattern as useFlowMap.ts. The previous volume stays on screen while a new
 * one loads, so dragging the ws/wd sliders never flashes an empty scene. */
export function useFlowVolume(params: {
  location: Location | null;
  years: number;
  ti: number;
  atSea: boolean;
  turbine: TurbineSelection | null;
  layout: LayoutPoint[];
  wakeModel: string;
  ws: number;
  wd: number;
  debounceMs?: number;
}) {
  const { location, years, ti, atSea, turbine, layout, wakeModel, ws, wd, debounceMs = 250 } = params;
  const [volume, setVolume] = useState<FlowVolume | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      if (!location || !turbine || layout.length === 0) {
        setVolume(null);
        return;
      }
      setLoading(true);
      setError(null);
      getFlowVolume({ lat: location.lat, lon: location.lon, years, ti, atSea, turbine, layout, wakeModel, ws, wd })
        .then((res) => !cancelled && setVolume(decodeFlowVolume(res)))
        .catch((e) => !cancelled && setError(e instanceof ApiClientError ? e.message : "Could not compute the 3D wake field."))
        .finally(() => !cancelled && setLoading(false));
    }, debounceMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location?.lat, location?.lon, years, ti, atSea, turbine, JSON.stringify(layout), wakeModel, ws, wd, debounceMs]);

  return { volume, loading, error };
}
