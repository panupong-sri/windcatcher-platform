import { useDeferredValue, useMemo } from "react";
import { planCables, type CableChoice, type CablePlan } from "./cables";
import { toMetres } from "./sitePolygon";
import { useWindCatcherStore } from "./store";

/** The cable plan of the farm in the editor. `moving` holds choices not saved yet, such as a marker being dragged. */
export function useCables(moving?: Partial<CableChoice> | null): CablePlan | null {
  const { farm, turbineDetail, cables, goal, facts, location, siteMode, corners } = useWindCatcherStore();
  // Finding the best spot takes a moment, so the route may trail a turbine being dragged.
  const layout = useDeferredValue(farm.layout);
  const atSea = goal.depthM != null;
  const spec = turbineDetail?.spec;
  const known = facts && location && facts.lat === location.lat && facts.lon === location.lon;
  const shore = useMemo(() => (known && !facts.onLand ? toMetres([facts.shore], location)[0] : null), [known, facts, location]);
  const boundary = useMemo(() => (siteMode === "polygon" && corners.length >= 3 && location ? toMetres(corners, location) : undefined), [siteMode, corners, location]);
  return useMemo(
    () => (spec ? planCables(layout, spec.rotorDiameterM, spec.ratedKw, { ...cables, ...moving }, { atSea, shore, boundary }) : null),
    [layout, spec, cables, moving, atSea, shore, boundary],
  );
}
