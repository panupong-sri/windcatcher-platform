/** Runs the farm search. It lives outside the page, so any step can start it. */
import { create } from "zustand";
import { ApiClientError, findSiteLimit, searchLayouts } from "./apiClient";
import { outlineProblem } from "./coordinates";
import type { Candidate, Entry } from "./optimizer";
import { toMetres } from "./sitePolygon";
import { useWindCatcherStore } from "./store";
import type { OptimizerCase, SiteLimit } from "./types";

type Progress = { done: number; total: number; label: string };

type SearchState = {
  /** Turbines that can be searched. */
  entries: Entry[] | null;
  progress: Progress | null;
  /** Working out what the site can hold, after the designs are shown. */
  limiting: Progress | null;
  error: string | null;
  limitError: string | null;
  /** Turbines are being moved one by one. Each move clears the farm results. */
  improving: boolean;
};

export const useSearch = create<SearchState>()(() => ({ entries: null, progress: null, limiting: null, error: null, limitError: null, improving: false }));

const set = useSearch.setState;
let running: AbortController | null = null;

/** Everything the search depends on. A change to any of it makes a running search stale. */
const inputs = () => {
  const { location, siteMode, corners, years, ti, goal, farm } = useWindCatcherStore.getState();
  return [location, siteMode, corners, years, ti, goal.depthM != null, goal.targetMw, goal.setbackTips, goal.excluded, farm.wakeModel];
};

/** Ceilings already worked out. They don't depend on the wanted MW. */
const known = new Map<string, SiteLimit>();
async function limitOf(params: OptimizerCase & { lossLimit: number }, signal: AbortSignal): Promise<SiteLimit & { at: number }> {
  const key = JSON.stringify(params);
  const limit = known.get(key) ?? (await findSiteLimit(params, signal));
  known.set(key, limit);
  return { ...limit, at: params.lossLimit };
}

const message = (e: unknown, fallback: string) => (e instanceof ApiClientError ? e.message : fallback);

/** The shared request inputs, or what is missing. */
function shared(): Omit<OptimizerCase, "turbine"> | string {
  const { location, siteMode, corners, years, ti, goal, farm } = useWindCatcherStore.getState();
  const drawn = siteMode === "polygon";
  if (drawn && corners.length < 3) return "Draw at least 3 corners in Step 1 first.";
  const problem = drawn ? outlineProblem(corners) : null;
  if (problem) return problem;
  if (!location) return "Choose a location in Step 1 first.";
  return { lat: location.lat, lon: location.lon, years, ti, atSea: goal.depthM != null, wakeModel: farm.wakeModel, setbackTips: goal.setbackTips, boundary: drawn ? toMetres(corners, location) : undefined };
}

/** Searches one turbine after another, so progress shows and Cancel works. */
export async function startSearch() {
  cancelSearch();
  const { goal, setCandidates } = useWindCatcherStore.getState();
  const entries = (useSearch.getState().entries ?? []).filter((e) => !goal.excluded.includes(e.id));
  const base = shared();
  if (typeof base === "string") return set({ error: base });
  if (!entries.length) return set({ error: "Choose at least one turbine to compare." });
  if (goal.targetMw === null && !base.boundary) return set({ error: "Enter the farm size in MW. Only a drawn site has a most it can hold." });

  const stop = new AbortController();
  running = stop;
  const before = inputs();
  const { lossLimit } = goal;
  const stale = () => inputs().some((v, i) => v !== before[i]);
  set({ error: null, limitError: null });
  const found: Candidate[] = [];
  try {
    for (const [done, entry] of entries.entries()) {
      set({ progress: { done, total: entries.length, label: entry.label } });
      const params = { ...base, turbine: entry.selection };
      let candidate: Candidate;
      if (goal.targetMw !== null) candidate = { ...entry, search: await searchLayouts({ ...params, targetMw: goal.targetMw }, stop.signal) };
      else {
        const limit = await limitOf({ ...params, lossLimit }, stop.signal);
        const size = (count: number) => searchLayouts({ ...params, targetMw: (count * limit.ratedKw) / 1000 }, stop.signal);
        let count = Math.max(1, limit.count);
        let search = await size(count);
        // The full search judges a layout a little differently at times.
        while (count > 1 && search.options.length && search.options.every((o) => o.lossPct > lossLimit)) search = await size(--count);
        candidate = { ...entry, search, limit };
      }
      if (stop.signal.aborted) return;
      if (stale()) return set({ error: "The inputs changed during the search. Start it again." });
      found.push(candidate);
    }
    setCandidates(found);
  } catch (e) {
    if (!stop.signal.aborted) set({ error: message(e, "The search failed. Try again.") });
    return;
  } finally {
    if (running === stop) set({ progress: null });
  }
  if (base.boundary && goal.targetMw !== null) await findLimits();
  else if (running === stop) running = null;
}

/** Works out what the site can hold with each turbine of the search on screen. */
export async function findLimits() {
  const base = shared();
  const { candidates, goal, setSiteLimit } = useWindCatcherStore.getState();
  if (typeof base === "string" || !base.boundary || !candidates) return;
  running?.abort();
  const stop = new AbortController();
  running = stop;
  const before = inputs();
  const { lossLimit } = goal;
  set({ limitError: null });
  try {
    for (const [done, c] of candidates.entries()) {
      if (c.limit?.at === lossLimit) continue;
      set({ limiting: { done, total: candidates.length, label: c.label } });
      const limit = await limitOf({ ...base, turbine: c.selection, lossLimit }, stop.signal);
      if (stop.signal.aborted || inputs().some((v, i) => v !== before[i])) return;
      setSiteLimit(c.id, limit);
    }
  } catch (e) {
    if (!stop.signal.aborted) set({ limitError: message(e, "The most this site can hold could not be worked out.") });
  } finally {
    if (running === stop) {
      running = null;
      set({ limiting: null });
    }
  }
}

export function cancelSearch() {
  running?.abort();
  running = null;
  set({ progress: null, limiting: null });
}
