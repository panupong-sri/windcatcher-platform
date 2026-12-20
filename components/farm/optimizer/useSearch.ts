"use client";

import { useEffect, useRef, useState } from "react";
import { ApiClientError, searchLayouts } from "@/lib/apiClient";
import { outlineProblem } from "@/lib/coordinates";
import type { Candidate, Entry } from "@/lib/optimizer";
import { toMetres } from "@/lib/sitePolygon";
import { useWindCatcherStore } from "@/lib/store";

/** Everything the search depends on. A change to any of it makes a running search stale. */
const inputs = () => {
  const { location, siteMode, corners, years, ti, goal, farm } = useWindCatcherStore.getState();
  return [location, siteMode, corners, years, ti, goal.targetMw, goal.setbackTips, goal.excluded, farm.wakeModel];
};

/** Searches one turbine after another, so progress shows and Cancel works. */
export function useSearch() {
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  async function start(entries: Entry[]) {
    const { location, siteMode, corners, years, ti, goal, farm, setCandidates } = useWindCatcherStore.getState();
    const drawn = siteMode === "polygon";
    if (drawn && corners.length < 3) return setError("Draw at least 3 corners in Step 1 first.");
    const problem = drawn ? outlineProblem(corners) : null;
    if (problem) return setError(problem);
    if (!location) return setError("Choose a location in Step 1 first.");
    if (!entries.length) return setError("Choose at least one turbine to compare.");

    const stop = new AbortController();
    running.current = stop;
    const before = inputs();
    const stale = () => inputs().some((v, i) => v !== before[i]);
    setError(null);
    const found: Candidate[] = [];
    try {
      for (const [done, entry] of entries.entries()) {
        setProgress({ done, total: entries.length, label: entry.label });
        const search = await searchLayouts(
          {
            lat: location.lat, lon: location.lon, years, ti,
            turbine: entry.selection,
            wakeModel: farm.wakeModel,
            targetMw: goal.targetMw,
            setbackTips: goal.setbackTips,
            boundary: drawn ? toMetres(corners, location) : undefined,
          },
          stop.signal,
        );
        if (stop.signal.aborted) return;
        if (stale()) return setError("The inputs changed during the search. Start it again.");
        found.push({ ...entry, search });
      }
      setCandidates(found);
    } catch (e) {
      if (!stop.signal.aborted) setError(e instanceof ApiClientError ? e.message : "The search failed. Try again.");
    } finally {
      if (running.current === stop) {
        running.current = null;
        setProgress(null);
      }
    }
  }

  function cancel() {
    running.current?.abort();
    running.current = null;
    setProgress(null);
  }

  return { progress, error, start, cancel };
}
