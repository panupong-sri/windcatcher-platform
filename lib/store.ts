import { create } from "zustand";
import { persist } from "zustand/middleware";
import { centre, type LatLng } from "./sitePolygon";
import { DEFAULT_GOAL, type Candidate, type Goal } from "./optimizer";
import type { LayoutOption, Location, WindResource, TurbineSelection, TurbineSpec, TurbineCurve, LayoutPoint, SimulateResponse } from "./types";
import { DEFAULT_GRID_PARAMS, type GridParams } from "./layoutGrid";

export type TurbineDetail = {
  label: string;
  spec: TurbineSpec;
  curve: TurbineCurve;
};

export type FarmState = {
  layout: LayoutPoint[];
  gridParams: GridParams;
  wakeModel: string;
};

export const DEFAULT_FARM_STATE: FarmState = {
  layout: [],
  gridParams: DEFAULT_GRID_PARAMS,
  wakeModel: "NOJ",
};

export type SiteMode = "point" | "polygon";
/** Let the optimizer propose a farm, or draw one. */
export type DesignMode = "find" | "hand";

type WindCatcherState = {
  location: Location | null;
  /** How the farm's land is given. Single Turbine always uses the pin. */
  siteMode: SiteMode;
  corners: LatLng[];
  designMode: DesignMode;
  goal: Goal;
  /** Every searched turbine. Not saved in the browser. */
  candidates: Candidate[] | null;
  /** Wake settings of that search. Trying others in the simulation keeps it. */
  foundWith: { wakeModel: string; ti: number } | null;
  /** A found design was put into the layout editor. */
  applied: boolean;
  /** Turbine being looked at, when it isn't the recommended one. */
  viewedId: string | null;
  /** Layout picked by hand for that turbine. */
  viewedOption: LayoutOption | null;
  years: number;
  ti: number;
  resource: WindResource | null;
  turbineSelection: TurbineSelection | null;
  turbineDetail: TurbineDetail | null;
  singleResult: SimulateResponse | null;
  farm: FarmState;
  farmResult: SimulateResponse | null;
  selectedFarmTurbineId: number;

  setLocation: (location: Location | null) => void;
  setSiteMode: (mode: SiteMode) => void;
  setCorners: (corners: LatLng[]) => void;
  setDesignMode: (mode: DesignMode) => void;
  setGoal: (partial: Partial<Goal>) => void;
  setCandidates: (candidates: Candidate[]) => void;
  applyDesign: (selection: TurbineSelection, detail: TurbineDetail, layout: LayoutPoint[]) => void;
  setViewedId: (id: string | null) => void;
  setViewedOption: (id: string, option: LayoutOption) => void;
  setYears: (years: number) => void;
  setTi: (ti: number) => void;
  setResource: (resource: WindResource | null) => void;
  setTurbine: (selection: TurbineSelection, detail: TurbineDetail) => void;
  setSingleResult: (result: SimulateResponse | null) => void;
  setFarm: (partial: Partial<FarmState>) => void;
  setFarmResult: (result: SimulateResponse | null) => void;
  setSelectedFarmTurbineId: (id: number) => void;
};

const NO_SEARCH = { candidates: null, foundWith: null, applied: false, viewedId: null, viewedOption: null };
/** Goals that only change which of the found layouts wins. */
const CHOICE: (keyof Goal)[] = ["lossLimit", "maxRatio", "capex", "om", "rate", "life"];
const moved = (location: Location | null) => ({ location, resource: null, singleResult: null, farmResult: null, ...NO_SEARCH });

export const useWindCatcherStore = create<WindCatcherState>()(
  persist(
    (set) => ({
      location: null,
      siteMode: "point",
      corners: [],
      designMode: "find",
      goal: DEFAULT_GOAL,
      ...NO_SEARCH,
      years: 3,
      ti: 0.1,
      resource: null,
      turbineSelection: null,
      turbineDetail: null,
      singleResult: null,
      farm: DEFAULT_FARM_STATE,
      farmResult: null,
      selectedFarmTurbineId: 0,

      // A pin placed by hand has left the drawn site.
      setLocation: (location) => set({ ...moved(location), siteMode: "point" }),
      setSiteMode: (siteMode) =>
        set((s) => ({ siteMode, ...(siteMode === "polygon" && s.corners.length >= 3 ? moved(centre(s.corners)) : NO_SEARCH) })),
      setCorners: (corners) => set({ corners, ...NO_SEARCH, ...(corners.length >= 3 && moved(centre(corners))) }),
      setDesignMode: (designMode) => set({ designMode }),
      setGoal: (partial) =>
        set((s) => ({
          goal: { ...s.goal, ...partial },
          viewedOption: null,
          ...(Object.keys(partial).some((k) => !CHOICE.includes(k as keyof Goal)) && NO_SEARCH),
        })),
      setCandidates: (candidates) =>
        set((s) => ({ ...NO_SEARCH, candidates, foundWith: { wakeModel: s.farm.wakeModel, ti: s.ti } })),
      applyDesign: (turbineSelection, turbineDetail, layout) =>
        set((s) => ({ turbineSelection, turbineDetail, farm: { ...s.farm, layout }, applied: true, singleResult: null, farmResult: null })),
      setViewedId: (viewedId) => set({ viewedId, viewedOption: null }),
      setViewedOption: (viewedId, viewedOption) => set({ viewedId, viewedOption }),
      setYears: (years) => set({ years }),
      setTi: (ti) => set({ ti, singleResult: null, farmResult: null }),
      setResource: (resource) => set({ resource }),
      setTurbine: (turbineSelection, turbineDetail) =>
        set({ turbineSelection, turbineDetail, singleResult: null, farmResult: null }),
      setSingleResult: (singleResult) => set({ singleResult }),
      // A result must match the design on screen. The grid numbers change
      // nothing until a new grid is generated.
      setFarm: (partial) =>
        set((s) => ({
          farm: { ...s.farm, ...partial },
          ...((partial.layout || partial.wakeModel) && { farmResult: null }),
        })),
      setFarmResult: (farmResult) => set({ farmResult, selectedFarmTurbineId: 0 }),
      setSelectedFarmTurbineId: (selectedFarmTurbineId) => set({ selectedFarmTurbineId }),
    }),
    {
      name: "windcatcher",
      version: 1,
      partialize: (s): WindCatcherState => ({ ...s, ...NO_SEARCH }),
      // Results saved before version 1 left out air density.
      migrate: (saved) => ({ ...(saved as WindCatcherState), resource: null, singleResult: null, farmResult: null }),
    }
  )
);
